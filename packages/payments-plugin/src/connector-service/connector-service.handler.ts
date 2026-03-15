import { LanguageCode } from '@vendure/common/lib/generated-types';
import { PaymentMethodHandler, UserInputError } from '@vendure/core';
import { PaymentClient, types } from 'hs-playlib';

import {
    ConnectorServicePluginOptions,
    buildCardOrTokenPaymentMethod,
    describeConnectorStatus,
    extractErrorMessage,
    getConnectorServicePluginOptions,
    mapAuthenticationType,
    mapCaptureMethod,
    normalizePaymentAddress,
    normalizeCustomer,
    resolveEnvironment,
    toMoney,
} from './connector-service.common';
import { ConnectorServicePaymentMetadata } from './connector-service.types';

const STRIPE_API_BASE_URL = 'https://api.stripe.com/';

function getConnectorConfig(args: ConnectorServicePluginOptions): types.IConnectorConfig {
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

function getResolvedArgs(args: Record<string, any>): ConnectorServicePluginOptions {
    const options = getConnectorServicePluginOptions();
    return {
        apiKey: args.apiKey ?? options.apiKey,
        environment: args.environment ?? options.environment,
    };
}

function mapCreatePaymentState(status?: string): 'Authorized' | 'Settled' | 'Declined' | 'Error' {
    switch (status) {
        case 'AUTHORIZED':
        case 'PARTIALLY_AUTHORIZED':
            return 'Authorized';
        case 'CHARGED':
        case 'PARTIAL_CHARGED':
        case 'PARTIAL_CHARGED_AND_CHARGEABLE':
            return 'Settled';
        case 'AUTHORIZATION_FAILED':
        case 'FAILURE':
        case 'VOID_FAILED':
        case 'CAPTURE_FAILED':
            return 'Declined';
        default:
            return 'Error';
    }
}

export const connectorServiceStripePaymentMethodHandler = new PaymentMethodHandler({
    code: 'connector-service-stripe',
    description: [
        {
            languageCode: LanguageCode.en,
            value: 'Stripe payments routed through Connector Service',
        },
    ],
    args: {
        apiKey: {
            type: 'string',
            label: [{ languageCode: LanguageCode.en, value: 'Stripe secret API key' }],
        },
        environment: {
            type: 'string',
            label: [{ languageCode: LanguageCode.en, value: 'Connector environment' }],
            defaultValue: 'sandbox',
        },
    },
    async createPayment(_ctx, order, amount, args, metadata) {
        const connectorMetadata = (metadata ?? {}) as ConnectorServicePaymentMetadata;
        if (connectorMetadata.paymentIntentId) {
            const status = connectorMetadata.paymentIntentStatus ?? connectorMetadata.connectorServiceStatus ?? 'UNKNOWN';
            const resolvedAmount = connectorMetadata.paymentIntentAmountReceived ?? amount;
            const mappedState = mapCreatePaymentState(status);
            const commonMetadata = {
                connectorTransactionId: connectorMetadata.connectorTransactionId ?? connectorMetadata.paymentIntentId,
                connectorServiceStatus: status,
                rawConnectorResponse: connectorMetadata.rawConnectorResponse
                    ? { value: connectorMetadata.rawConnectorResponse }
                    : null,
            };

            if (mappedState === 'Declined') {
                return {
                    amount: resolvedAmount,
                    state: 'Declined' as const,
                    transactionId: connectorMetadata.paymentIntentId,
                    errorMessage: `Connector Service reported ${status}`,
                    metadata: commonMetadata,
                };
            }

            if (mappedState === 'Error') {
                return {
                    amount: resolvedAmount,
                    state: 'Error' as const,
                    transactionId: connectorMetadata.paymentIntentId,
                    errorMessage: `Connector Service reported ${status}`,
                    metadata: commonMetadata,
                };
            }

            return {
                amount: resolvedAmount,
                state: mappedState,
                transactionId: connectorMetadata.paymentIntentId,
                metadata: commonMetadata,
            };
        }

        try {
            const resolvedArgs = getResolvedArgs(args as Record<string, any>);
            const client = new PaymentClient(getConnectorConfig(resolvedArgs));
            const authorizeResponse = await client.authorize({
                merchantTransactionId: order.code,
                amount: toMoney(amount, order.currencyCode),
                paymentMethod: buildCardOrTokenPaymentMethod(connectorMetadata as Record<string, any>),
                customer: normalizeCustomer(connectorMetadata.customer),
                address: normalizePaymentAddress(connectorMetadata.address),
                description: connectorMetadata.description,
                captureMethod:
                    mapCaptureMethod(connectorMetadata.captureMethod) ?? types.CaptureMethod.MANUAL,
                authType: mapAuthenticationType(
                    !!connectorMetadata.authenticationData,
                    connectorMetadata.enrolledFor3ds ?? connectorMetadata.enrolledFor_3ds,
                ),
            });

            const status = describeConnectorStatus(authorizeResponse.status) ?? 'UNKNOWN';
            const mappedState = mapCreatePaymentState(status);
            const transactionId =
                authorizeResponse.connectorTransactionId ??
                (() => {
                    try {
                        return JSON.parse(authorizeResponse.rawConnectorResponse?.value ?? '{}').id;
                    } catch {
                        return undefined;
                    }
                })();
            const commonMetadata = {
                connectorTransactionId: transactionId ?? '',
                connectorServiceStatus: status,
                redirectionData: authorizeResponse.redirectionData ?? null,
                rawConnectorResponse: authorizeResponse.rawConnectorResponse ?? null,
            };

            if (mappedState === 'Declined') {
                return {
                    amount,
                    state: 'Declined' as const,
                    transactionId: transactionId ?? '',
                    errorMessage: extractErrorMessage(authorizeResponse.error) ?? `Connector Service reported ${status}`,
                    metadata: commonMetadata,
                };
            }

            if (mappedState === 'Error') {
                return {
                    amount,
                    state: 'Error' as const,
                    transactionId: transactionId ?? '',
                    errorMessage: extractErrorMessage(authorizeResponse.error) ?? `Connector Service authorize returned ${status}`,
                    metadata: commonMetadata,
                };
            }

            return {
                amount,
                state: mappedState,
                transactionId: transactionId ?? '',
                metadata: commonMetadata,
            };
        } catch (error: unknown) {
            return {
                amount,
                state: 'Error' as const,
                transactionId: '',
                errorMessage: extractErrorMessage(error) ?? 'Connector Service authorize failed',
                metadata: {
                    error: extractErrorMessage(error) ?? String(error),
                },
            };
        }
    },
    settlePayment() {
        return {
            success: false,
            errorMessage: 'Capture is not implemented in the Connector Service Stripe demo flow',
        };
    },
    cancelPayment() {
        return {
            success: false,
            errorMessage: 'Void is not implemented in the Connector Service Stripe demo flow',
        };
    },
    createRefund() {
        return {
            state: 'Failed' as const,
            transactionId: '',
            metadata: {
                error: 'Refund is not implemented in the Connector Service Stripe demo flow',
            },
        };
    },
});
