import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import { PAYMENT_CURRENCY } from "./payment.types";

export interface SSLCommerzInitParams {
  transactionId: string;
  amount: number;
  purpose: string;
  customerName: string;
  customerEmail: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
}

export interface SSLCommerzInitResult {
  gatewayPageUrl: string;
  sessionKey: string | null;
}

export interface SSLCommerzValidationResult {
  isValid: boolean;
  status: string;
  transactionId: string | null;
  validationId: string | null;
  bankTransactionId: string | null;
  amount: number | null;
  currency: string | null;
  paymentMethod: string | null;
}

interface RawInitResponse {
  status?: string;
  failedreason?: string;
  GatewayPageURL?: string;
  sessionkey?: string;
}

interface RawValidationResponse {
  status?: string;
  tran_id?: string;
  val_id?: string;
  bank_tran_id?: string;
  amount?: string;
  currency?: string;
  currency_type?: string;
  card_type?: string;
  card_issuer?: string;
}

function getBaseUrl(): string {
  return env.sslcommerzIsLive
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";
}

function assertSSLCommerzConfigured(): {
  storeId: string;
  storePassword: string;
} {
  if (!env.sslcommerzStoreId || !env.sslcommerzStorePassword) {
    throw new AppError(
      "SSLCommerz payment gateway is not configured on this server.",
      503
    );
  }
  return {
    storeId: env.sslcommerzStoreId,
    storePassword: env.sslcommerzStorePassword,
  };
}

/**
 * Initiates a hosted SSLCommerz v4 checkout session.
 * Never logs or exposes store credentials.
 */
export async function initSSLCommerzSession(
  params: SSLCommerzInitParams
): Promise<SSLCommerzInitResult> {
  const { storeId, storePassword } = assertSSLCommerzConfigured();

  const body = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePassword,
    total_amount: params.amount.toFixed(2),
    currency: PAYMENT_CURRENCY,
    tran_id: params.transactionId,
    success_url: params.successUrl,
    fail_url: params.failUrl,
    cancel_url: params.cancelUrl,
    ipn_url: params.ipnUrl,
    shipping_method: "NO",
    product_name: params.purpose.slice(0, 100),
    product_category: "Voluntary Contribution",
    product_profile: "non-physical-goods",
    cus_name: params.customerName.slice(0, 50) || "HemoLink Supporter",
    cus_email: params.customerEmail,
    cus_add1: "Bangladesh",
    cus_city: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    cus_phone: "01700000000",
  });

  const endpoint = `${getBaseUrl()}/gwprocess/v4/api.php`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new AppError(
      "Unable to reach SSLCommerz payment gateway. Please try again.",
      502
    );
  }

  const data = (await response.json().catch(() => null)) as RawInitResponse | null;
  if (!data || data.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new AppError(
      data?.failedreason ||
        "SSLCommerz did not return a valid checkout session URL.",
      502
    );
  }

  return {
    gatewayPageUrl: data.GatewayPageURL,
    sessionKey: data.sessionkey ?? null,
  };
}

/**
 * Validates a transaction server-to-server with SSLCommerz's Validation API.
 * Never trusts browser redirect parameters alone.
 */
export async function validateSSLCommerzTransaction(
  valId: string
): Promise<SSLCommerzValidationResult> {
  const { storeId, storePassword } = assertSSLCommerzConfigured();

  const url = new URL(`${getBaseUrl()}/validator/api/validationserverAPI.php`);
  url.searchParams.set("val_id", valId);
  url.searchParams.set("store_id", storeId);
  url.searchParams.set("store_passwd", storePassword);
  url.searchParams.set("format", "json");

  const response = await fetch(url.toString(), {
    method: "GET",
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new AppError(
      "Unable to verify transaction with SSLCommerz gateway.",
      502
    );
  }

  const data = (await response.json().catch(() => null)) as
    | RawValidationResponse
    | null;

  if (!data) {
    return {
      isValid: false,
      status: "INVALID_RESPONSE",
      transactionId: null,
      validationId: null,
      bankTransactionId: null,
      amount: null,
      currency: null,
      paymentMethod: null,
    };
  }

  const status = (data.status ?? "").toUpperCase();
  const numericAmount =
    data.amount !== undefined ? Number.parseFloat(data.amount) : Number.NaN;

  return {
    isValid: status === "VALID" || status === "VALIDATED",
    status,
    transactionId: data.tran_id ?? null,
    validationId: data.val_id ?? null,
    bankTransactionId: data.bank_tran_id ?? null,
    amount: Number.isFinite(numericAmount) ? numericAmount : null,
    currency: data.currency_type ?? data.currency ?? null,
    paymentMethod: data.card_type ?? data.card_issuer ?? null,
  };
}

/**
 * Pure helper verifying gateway validation output against our persisted record.
 */
export function verifyGatewayMatch(
  expected: { transactionId: string; amount: number; currency: string },
  validation: SSLCommerzValidationResult
): boolean {
  if (!validation.isValid) return false;
  if (!validation.transactionId || validation.transactionId !== expected.transactionId) {
    return false;
  }
  if (!validation.currency || validation.currency.toUpperCase() !== expected.currency.toUpperCase()) {
    return false;
  }
  if (validation.amount === null || !Number.isFinite(validation.amount)) {
    return false;
  }
  return Math.abs(validation.amount - expected.amount) < 0.01;
}
