import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { Allow, Ctx, Permission, RequestContext } from '@vendure/core';

import { ConnectorServiceService } from './connector-service.service';

@Resolver()
export class ConnectorServiceResolver {
    constructor(private connectorServiceService: ConnectorServiceService) {}

    @Mutation()
    @Allow(Permission.Public)
    async createConnectorServiceStripePaymentIntent(@Ctx() ctx: RequestContext): Promise<string> {
        return this.connectorServiceService.createPaymentIntent(ctx);
    }

    @Mutation()
    @Allow(Permission.Public)
    async completeConnectorServiceStripePayment(
        @Ctx() ctx: RequestContext,
        @Args('paymentIntentId') paymentIntentId: string,
    ): Promise<string> {
        return this.connectorServiceService.completePayment(ctx, paymentIntentId);
    }
}
