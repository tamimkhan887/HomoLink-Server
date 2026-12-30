export const PAYMENT_STATUSES = {
  PENDING: "PENDING",
  SUCCESS: "SUCCESS",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
  EXPIRED: "EXPIRED",
} as const;

export type PaymentStatus =
  (typeof PAYMENT_STATUSES)[keyof typeof PAYMENT_STATUSES];

export const VERIFICATION_STATUSES = {
  UNVERIFIED: "UNVERIFIED",
  VERIFIED: "VERIFIED",
  FAILED: "FAILED",
} as const;

export type PaymentVerificationStatus =
  (typeof VERIFICATION_STATUSES)[keyof typeof VERIFICATION_STATUSES];

export const PAYMENT_CURRENCY = "BDT" as const;
export const PAYMENT_GATEWAY = "sslcommerz" as const;

export const MIN_CONTRIBUTION_BDT = 10;
export const MAX_CONTRIBUTION_BDT = 100000;

export const PRESET_CONTRIBUTION_AMOUNTS_BDT = [100, 200, 500, 1000] as const;

export const DEFAULT_CONTRIBUTION_PURPOSE = "Voluntary community contribution";

export interface PublicContributionDTO {
  id: string;
  contributorName: string;
  amount: number;
  currency: typeof PAYMENT_CURRENCY;
  purpose: string;
  completedAt: string;
}

export interface PaymentTransactionDTO {
  id: string;
  userId: string;
  transactionId: string;
  gateway: typeof PAYMENT_GATEWAY;
  amount: number;
  currency: typeof PAYMENT_CURRENCY;
  purpose: string;
  status: PaymentStatus;
  verificationStatus: PaymentVerificationStatus;
  paymentMethod: string | null;
  gatewayTransactionId: string | null;
  gatewayValidationId: string | null;
  initiatedAt: string;
  completedAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SSLCommerzCallbackPayload {
  tran_id?: string;
  val_id?: string;
  status?: string;
  amount?: string;
  currency?: string;
  bank_tran_id?: string;
  card_type?: string;
  store_amount?: string;
  value_a?: string;
}
