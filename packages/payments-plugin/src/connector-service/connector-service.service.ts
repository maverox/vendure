import { Injectable } from '@nestjs/common';
import {
    ActiveOrderService,
    Logger,
    Order,
    OrderService,
    OrderStateTransitionError,
    PaymentMethodService,
    RequestContext,
    TransactionalConnection,
    UserInputError,
} from '@vendure/core';
import { PaymentClient, types } from 'hs-playlib';

import {
    ConnectorServicePluginOptions,
    describeConnectorStatus,
    extractClientSecretFromCreateOrderResponse,
    getConfigArgValue,
    getConnectorServicePluginOptions,
    resolveEnvironment,
    toMoney,
} from './connector-service.common';
import { connectorServiceStripePaymentMethodHandler } from './connector-service.handler';

const loggerCtx = 'ConnectorServiceStripe';
const STRIPE_API_BASE_URL = 'https://api.stripe.com/';

@Injectable()
export class ConnectorServiceService {
    constructor(
        private activeOrderService: ActiveOrderService,
        private connection: TransactionalConnection,
        private orderService: OrderService,
        private paymentMethodService: PaymentMethodService,
    ) {}

    async createPaymentIntent(ctx: RequestContext): Promise<string> {
        const order = await this.getActiveOrderOrThrow(ctx);
        if (order.totalWithTax <= 0) {
            throw new UserInputError('Active order total must be greater than zero');
        }
        const paymentMethod = await this.getPaymentMethodForOrder(ctx, order);
        const args = this.getResolvedArgs(paymentMethod.handler.args ?? []);
        const client = new PaymentClient(this.getConnectorConfig(args));

        const response = await client.createOrder({
            merchantOrderId: order.code,
            amount: toMoney(order.totalWithTax, order.currencyCode),
            testMode: resolveEnvironment(args.environment) === types.Environment.SANDBOX,
            metadata: {
                value: JSON.stringify({
                    channelToken: ctx.channel.token,
                    orderCode: order.code,
                    orderId: order.id,
                    languageCode: ctx.languageCode,
                }),
            },
        });

        const clientSecret = extractClientSecretFromCreateOrderResponse(response);

        if (!clientSecret) {
            const status = describeConnectorStatus(response.status) ?? 'UNKNOWN';
            const raw = response.rawConnectorResponse?.value ?? response.rawConnectorRequest?.value ?? '';
            Logger.error(
                `CreateOrder did not yield a Stripe client secret. Status=${status}. Raw=${raw}`,
                loggerCtx,
            );
            throw new UserInputError(
                `Connector Service did not return a Stripe client secret. Status: ${status}`,
            );
        }

        return clientSecret;
    }

    async completePayment(ctx: RequestContext, paymentIntentId: string): Promise<string> {
        const order = await this.getActiveOrderOrThrow(ctx);
        const hydratedOrder = await this.connection.getRepository(ctx, Order).findOne({
            where: { id: order.id as any },
            relations: ['payments'],
        });
        const existingPayment = hydratedOrder?.payments?.find(payment => payment.transactionId === paymentIntentId);
        if (existingPayment) {
            return existingPayment.state;
        }

        await this.ensureArrangingPaymentState(ctx, order.id);

        const paymentMethod = await this.getPaymentMethodForOrder(ctx, order);
        const args = this.getResolvedArgs(paymentMethod.handler.args ?? []);
        const client = new PaymentClient(this.getConnectorConfig(args));

        const response = await client.get({
            connectorTransactionId: paymentIntentId,
            amount: toMoney(order.totalWithTax, order.currencyCode),
            testMode: resolveEnvironment(args.environment) === types.Environment.SANDBOX,
        });

        const statusLabel = describeConnectorStatus(response.status) ?? 'UNKNOWN';

        const terminalState = this.mapCompletionState(statusLabel);
        if (!terminalState) {
            throw new UserInputError(`Stripe payment intent ${paymentIntentId} is not ready. Status: ${statusLabel}`);
        }

        const amountReceived =
            this.getMinorAmount((response as any).capturedAmount) ??
            this.getMinorAmount((response as any).amount) ??
            order.totalWithTax;
        const addPaymentResult = await this.orderService.addPaymentToOrder(ctx, order.id, {
            method: paymentMethod.code,
            metadata: {
                paymentIntentAmountReceived: amountReceived,
                paymentIntentId,
                paymentIntentStatus: statusLabel,
                connectorServiceStatus: statusLabel,
                connectorTransactionId: response.connectorTransactionId ?? paymentIntentId,
                rawConnectorResponse: response.rawConnectorResponse?.value ?? null,
            },
        });

        if (addPaymentResult instanceof OrderStateTransitionError) {
            throw addPaymentResult;
        }
        if (!(addPaymentResult instanceof Order)) {
            const message = (addPaymentResult as any).message ?? 'Unknown payment completion error';
            throw new UserInputError(message);
        }

        return terminalState;
    }

    private async getActiveOrderOrThrow(ctx: RequestContext): Promise<Order> {
        const order = await this.activeOrderService.getActiveOrder(ctx, undefined);
        if (!order) {
            throw new UserInputError('No active order found for session');
        }
        return order;
    }

    private async ensureArrangingPaymentState(ctx: RequestContext, orderId: string | number): Promise<void> {
        const order = await this.orderService.findOne(ctx, orderId as any);
        if (!order) {
            throw new UserInputError('No active order found for session');
        }
        if (order.state === 'ArrangingPayment') {
            return;
        }
        const result = await this.orderService.transitionToState(ctx, orderId as any, 'ArrangingPayment');
        if (result instanceof OrderStateTransitionError) {
            throw result;
        }
    }

    private async getPaymentMethodForOrder(ctx: RequestContext, order: Order): Promise<any> {
        const [eligiblePaymentMethods, paymentMethods] = await Promise.all([
            this.paymentMethodService.getEligiblePaymentMethods(ctx, order),
            this.paymentMethodService.findAll(ctx, {
                filter: {
                    enabled: { eq: true },
                },
            }),
        ]);

        const paymentMethod = paymentMethods.items.find(
            method => method.handler.code === connectorServiceStripePaymentMethodHandler.code,
        );
        if (!paymentMethod) {
            throw new UserInputError('No enabled Connector Service payment method found');
        }

        const eligible = eligiblePaymentMethods.some(method => method.code === paymentMethod.code);
        if (!eligible) {
            throw new UserInputError(
                `Connector Service payment method is not eligible for order ${order.code}`,
            );
        }

        return paymentMethod;
    }

    private getResolvedArgs(args: unknown): ConnectorServicePluginOptions {
        const options = getConnectorServicePluginOptions();
        const environmentArg = getConfigArgValue(args, 'environment');
        return {
            apiKey: getConfigArgValue(args, 'apiKey') ?? options.apiKey,
            environment:
                environmentArg === 'production'
                    ? 'production'
                    : environmentArg === 'sandbox'
                      ? 'sandbox'
                      : options.environment,
        };
    }

    private getConnectorConfig(args: ConnectorServicePluginOptions): types.IConnectorConfig {
        if (!args.apiKey) {
            throw new UserInputError('Missing Stripe API key for Connector Service payment method');
        }
        return {
            connectorConfig: {
                stripe: {
                    apiKey: {
                        value: args.apiKey,
                    },
                    baseUrl: STRIPE_API_BASE_URL,
                },
            },
            options: {
                environment: resolveEnvironment(args.environment),
            },
        };
    }

    private getMinorAmount(value: unknown): number | undefined {
        if (typeof value === 'number') {
            return value;
        }
        if (value && typeof value === 'object' && 'minorAmount' in (value as Record<string, unknown>)) {
            const minorAmount = (value as Record<string, unknown>).minorAmount;
            if (typeof minorAmount === 'number') {
                return minorAmount;
            }
        }
        return undefined;
    }

    private mapCompletionState(status: string): 'Authorized' | 'Settled' | undefined {
        switch (status) {
            case 'CHARGED':
            case 'PARTIAL_CHARGED':
            case 'PARTIAL_CHARGED_AND_CHARGEABLE':
                return 'Settled';
            case 'AUTHORIZED':
            case 'PARTIALLY_AUTHORIZED':
                return 'Authorized';
            default:
                return undefined;
        }
    }
}
