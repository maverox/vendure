import { types } from 'hs-playlib';

export interface ConnectorServicePluginOptions {
    handlerCode?: string;
    apiKey?: string;
    environment?: 'sandbox' | 'production';
    webhookSecret?: string;
    webhookAdditionalSecret?: string;
}

let pluginOptions: ConnectorServicePluginOptions = {};

export function setConnectorServicePluginOptions(options: ConnectorServicePluginOptions): void {
    pluginOptions = { ...options };
}

export function getConnectorServicePluginOptions(): ConnectorServicePluginOptions {
    return pluginOptions;
}

export function resolveEnvironment(environment?: string): types.Environment {
    return (environment || 'sandbox').toUpperCase() === 'PRODUCTION'
        ? types.Environment.PRODUCTION
        : types.Environment.SANDBOX;
}

export function toSecretString(value?: unknown): types.ISecretString | undefined {
    if (value == null) {
        return undefined;
    }
    if (typeof value === 'object' && value !== null && 'value' in value) {
        return value as types.ISecretString;
    }
    if (typeof value === 'object' && value !== null && 'secret' in value) {
        return {
            value: String((value as { secret?: unknown }).secret ?? ''),
        } as types.ISecretString;
    }
    return {
        value: typeof value === 'string' ? value : JSON.stringify(value),
    } as types.ISecretString;
}

export function toPlainString(value?: unknown): string | undefined {
    if (value == null) {
        return undefined;
    }
    if (typeof value === 'string') {
        return value;
    }
    if (typeof value === 'object' && value !== null) {
        if ('value' in value) {
            return String((value as { value?: unknown }).value ?? '');
        }
        if ('secret' in value) {
            return String((value as { secret?: unknown }).secret ?? '');
        }
    }
    return String(value);
}

export function toEnumLabel(enumType: Record<string, string | number>, value: unknown): string | undefined {
    if (value == null) {
        return undefined;
    }
    if (typeof value === 'number') {
        const label = enumType[value];
        return typeof label === 'string' ? label : String(value);
    }
    return String(value);
}

export function describeConnectorStatus(status: unknown): string | undefined {
    return (
        toEnumLabel(types.PaymentStatus as Record<string, string | number>, status) ||
        toEnumLabel(types.AuthorizationStatus as Record<string, string | number>, status) ||
        toEnumLabel(types.OperationStatus as Record<string, string | number>, status) ||
        toEnumLabel(types.RefundStatus as Record<string, string | number>, status)
    );
}

export function describeRefundStatus(status: unknown): string | undefined {
    return toEnumLabel(types.RefundStatus as Record<string, string | number>, status);
}

export function normalizeBoolean(value: unknown): boolean | undefined {
    if (typeof value === 'boolean') {
        return value;
    }
    if (typeof value === 'string') {
        if (value.toLowerCase() === 'true') {
            return true;
        }
        if (value.toLowerCase() === 'false') {
            return false;
        }
    }
    return undefined;
}

export function getConfigArgValue(args: unknown, name: string): string | undefined {
    if (!args) {
        return undefined;
    }
    if (Array.isArray(args)) {
        const match = args.find(arg => typeof arg === 'object' && arg !== null && (arg as any).name === name);
        return match && typeof (match as any).value === 'string' ? (match as any).value : undefined;
    }
    if (typeof args === 'object' && args !== null) {
        const directValue = (args as Record<string, unknown>)[name];
        return typeof directValue === 'string' ? directValue : undefined;
    }
    return undefined;
}

export function getIdentifierValue(value: unknown): string | undefined {
    if (value == null) {
        return undefined;
    }
    if (typeof value === 'string') {
        return value;
    }
    if (typeof value === 'object' && value !== null && 'id' in value) {
        return String((value as any).id);
    }
    return undefined;
}

export function mapCaptureMethod(captureMethod?: string): types.CaptureMethod | undefined {
    if (!captureMethod) {
        return undefined;
    }
    return captureMethod.toUpperCase() === 'AUTOMATIC'
        ? types.CaptureMethod.AUTOMATIC
        : types.CaptureMethod.MANUAL;
}

export function mapAuthenticationType(hasAuthenticationData: boolean, enrolledFor3ds?: boolean): types.AuthenticationType {
    return hasAuthenticationData || enrolledFor3ds
        ? types.AuthenticationType.THREE_DS
        : types.AuthenticationType.NO_THREE_DS;
}

export function normalizeCountryAlpha2(value?: unknown): types.CountryAlpha2 | undefined {
    if (typeof value === 'number') {
        return value as types.CountryAlpha2;
    }
    if (typeof value === 'string') {
        const enumValue = (types.CountryAlpha2 as Record<string, unknown>)[value.toUpperCase()];
        if (typeof enumValue === 'number') {
            return enumValue as types.CountryAlpha2;
        }
    }
    return undefined;
}

export function normalizeCurrency(value?: unknown): types.Currency | undefined {
    if (typeof value === 'number') {
        return value as types.Currency;
    }
    if (typeof value === 'string') {
        const enumValue = (types.Currency as Record<string, unknown>)[value.toUpperCase()];
        if (typeof enumValue === 'number') {
            return enumValue as types.Currency;
        }
    }
    return undefined;
}

export function toMoney(minorAmount?: number, currency?: unknown): types.IMoney | undefined {
    if (minorAmount == null) {
        return undefined;
    }
    return {
        minorAmount,
        currency: normalizeCurrency(currency),
    } as types.IMoney;
}

export function normalizeCardDetails(card?: Record<string, any>): types.ICardDetails | undefined {
    if (!card) {
        return undefined;
    }
    return {
        ...card,
        cardNumber: card.cardNumber
            ? {
                  value: toPlainString(card.cardNumber),
              }
            : undefined,
        cardExpMonth: toSecretString(card.cardExpMonth),
        cardExpYear: toSecretString(card.cardExpYear),
        cardCvc: toSecretString(card.cardCvc),
        cardHolderName: toSecretString(card.cardHolderName),
    } as types.ICardDetails;
}

export function normalizeCustomer(customer?: Record<string, any>): types.ICustomer | undefined {
    if (!customer) {
        return undefined;
    }
    return {
        ...customer,
        name: toPlainString(customer.name),
        email: toSecretString(customer.email),
        phoneNumber: toPlainString(customer.phoneNumber),
        phoneCountryCode: toPlainString(customer.phoneCountryCode),
    } as types.ICustomer;
}

export function normalizeAddress(address?: Record<string, any>): types.IAddress | undefined {
    if (!address) {
        return undefined;
    }
    return {
        ...address,
        firstName: toSecretString(address.firstName),
        lastName: toSecretString(address.lastName),
        line1: toSecretString(address.line1),
        line2: toSecretString(address.line2),
        line3: toSecretString(address.line3),
        city: toSecretString(address.city),
        state: toSecretString(address.state),
        zipCode: toSecretString(address.zipCode),
        countryAlpha2Code: normalizeCountryAlpha2(address.countryAlpha2Code),
        email: toSecretString(address.email),
        phoneNumber: toSecretString(address.phoneNumber),
        phoneCountryCode: toPlainString(address.phoneCountryCode),
    } as types.IAddress;
}

export function normalizePaymentAddress(address?: Record<string, any>): types.IPaymentAddress | undefined {
    if (!address) {
        return undefined;
    }
    return {
        ...address,
        billingAddress: normalizeAddress(address.billingAddress),
        shippingAddress: normalizeAddress(address.shippingAddress),
    } as types.IPaymentAddress;
}

export function normalizePaymentMethod(paymentMethod?: Record<string, any>): types.IPaymentMethod | undefined {
    if (!paymentMethod) {
        return undefined;
    }
    return {
        ...paymentMethod,
        card: normalizeCardDetails(paymentMethod.card),
        cardProxy: normalizeCardDetails(paymentMethod.cardProxy),
        cardDetailsForNetworkTransactionId: paymentMethod.cardDetailsForNetworkTransactionId
            ? {
                  ...paymentMethod.cardDetailsForNetworkTransactionId,
                  cardNumber: paymentMethod.cardDetailsForNetworkTransactionId.cardNumber
                      ? {
                            value: toPlainString(paymentMethod.cardDetailsForNetworkTransactionId.cardNumber),
                        }
                      : undefined,
                  cardExpMonth: toSecretString(paymentMethod.cardDetailsForNetworkTransactionId.cardExpMonth),
                  cardExpYear: toSecretString(paymentMethod.cardDetailsForNetworkTransactionId.cardExpYear),
                  cardHolderName: toSecretString(paymentMethod.cardDetailsForNetworkTransactionId.cardHolderName),
              }
            : undefined,
        token: paymentMethod.token
            ? {
                  ...paymentMethod.token,
                  token: toSecretString(paymentMethod.token.token),
              }
            : undefined,
    } as types.IPaymentMethod;
}

export function buildCardOrTokenPaymentMethod(input: Record<string, any>): types.IPaymentMethod | undefined {
    if (input.paymentMethod) {
        return normalizePaymentMethod(input.paymentMethod);
    }
    if (input.paymentMethodToken) {
        return {
            token: {
                token: toSecretString(input.paymentMethodToken),
            },
        } as unknown as types.IPaymentMethod;
    }
    if (input.card) {
        return {
            card: normalizeCardDetails(input.card),
        } as unknown as types.IPaymentMethod;
    }
    return undefined;
}

export function extractErrorMessage(error: unknown): string | undefined {
    if (!error) {
        return undefined;
    }
    if (typeof error === 'string') {
        return error;
    }
    if (typeof error === 'object' && error !== null) {
        if (typeof (error as any).message === 'string') {
            return (error as any).message;
        }
        if (typeof (error as any).reason === 'string') {
            return (error as any).reason;
        }
        return JSON.stringify(error);
    }
    return String(error);
}

export function normalizeHeaders(headers: Record<string, unknown>): Record<string, string> {
    return Object.entries(headers).reduce<Record<string, string>>((result, [key, value]) => {
        if (Array.isArray(value)) {
            result[key] = value.join(',');
            return result;
        }
        if (value == null) {
            return result;
        }
        result[key] = String(value);
        return result;
    }, {});
}

export function resolveHttpMethod(method?: string): types.HttpMethod | undefined {
    switch ((method || 'POST').toUpperCase()) {
        case 'GET':
            return types.HttpMethod.HTTP_METHOD_GET;
        case 'POST':
            return types.HttpMethod.HTTP_METHOD_POST;
        case 'PUT':
            return types.HttpMethod.HTTP_METHOD_PUT;
        case 'DELETE':
            return types.HttpMethod.HTTP_METHOD_DELETE;
        default:
            return undefined;
    }
}

function toRecord(value: unknown): Record<string, any> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return undefined;
    }
    return value as Record<string, any>;
}

function secretValue(value: unknown): unknown {
    const record = toRecord(value);
    if (!record) {
        return value;
    }
    if (typeof record.value === 'string') {
        return record.value;
    }
    if (typeof record.secret === 'string') {
        return record.secret;
    }
    return value;
}

export function parseSecretJson(value: unknown): any {
    const unwrapped = secretValue(value);
    if (typeof unwrapped !== 'string') {
        return unwrapped;
    }
    try {
        return JSON.parse(unwrapped);
    } catch {
        return unwrapped;
    }
}

export function extractClientSecret(value: unknown): string | undefined {
    const normalized = parseSecretJson(value);
    const stack: unknown[] = [normalized];
    while (stack.length) {
        const current = stack.pop();
        if (!current) {
            continue;
        }
        const primitive = secretValue(current);
        if (typeof primitive === 'string') {
            if (primitive.includes('_secret_')) {
                return primitive;
            }
            continue;
        }
        if (Array.isArray(primitive)) {
            for (const item of primitive) {
                stack.push(item);
            }
            continue;
        }
        const record = toRecord(primitive);
        if (!record) {
            continue;
        }
        const direct = record.clientSecret ?? record.client_secret;
        if (typeof direct === 'string') {
            return direct;
        }
        for (const nested of Object.values(record)) {
            stack.push(nested);
        }
    }
    return undefined;
}

export function extractClientSecretFromCreateOrderResponse(
    response: types.IPaymentServiceCreateOrderResponse,
): string | undefined {
    return (
        extractClientSecret(response.sessionToken as unknown) ??
        extractClientSecret(response.rawConnectorResponse) ??
        extractClientSecret(response.rawConnectorRequest)
    );
}
