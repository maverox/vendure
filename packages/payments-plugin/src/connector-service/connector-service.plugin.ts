import { PluginCommonModule, RuntimeVendureConfig, VendurePlugin } from '@vendure/core';
import gql from 'graphql-tag';

import {
    ConnectorServicePluginOptions,
    setConnectorServicePluginOptions,
} from './connector-service.common';
import { connectorServiceStripePaymentMethodHandler } from './connector-service.handler';
import { ConnectorServiceResolver } from './connector-service.resolver';
import { ConnectorServiceService } from './connector-service.service';

@VendurePlugin({
    imports: [PluginCommonModule],
    providers: [ConnectorServiceService],
    shopApiExtensions: {
        schema: gql`
            extend type Mutation {
                createConnectorServiceStripePaymentIntent: String!
                completeConnectorServiceStripePayment(paymentIntentId: String!): String!
            }
        `,
        resolvers: [ConnectorServiceResolver],
    },
    configuration: (config: RuntimeVendureConfig) => {
        config.paymentOptions.paymentMethodHandlers.push(connectorServiceStripePaymentMethodHandler);
        return config;
    },
})
export class ConnectorServicePlugin {
    static init(options: ConnectorServicePluginOptions = {}): typeof ConnectorServicePlugin {
        setConnectorServicePluginOptions(options);
        return ConnectorServicePlugin;
    }
}
