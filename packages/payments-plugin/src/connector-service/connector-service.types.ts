import { Request } from 'express';

export interface ConnectorServicePaymentMetadata {
    paymentIntentId?: string;
    paymentIntentAmountReceived?: number;
    paymentIntentStatus?: string;
    connectorServiceStatus?: string;
    connectorTransactionId?: string;
    paymentMethodToken?: string;
    card?: Record<string, any>;
    paymentMethod?: Record<string, any>;
    customer?: Record<string, any>;
    address?: Record<string, any>;
    browserInfo?: Record<string, any>;
    authenticationData?: Record<string, any>;
    redirectionResponse?: Record<string, any>;
    state?: Record<string, any>;
    metadata?: Record<string, any>;
    connectorFeatureData?: Record<string, any>;
    captureMethod?: string;
    continueRedirectionUrl?: string;
    returnUrl?: string;
    description?: string;
    connectorOrderReferenceId?: string;
    enrolledFor3ds?: boolean;
    enrolledFor_3ds?: boolean;
    rawConnectorResponse?: string | null;
}

export interface RequestWithRawBody extends Request {
    rawBody?: Buffer;
}
