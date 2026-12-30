import { Schema, model, models, type Model } from "mongoose";
import {
  DEFAULT_CONTRIBUTION_PURPOSE,
  MIN_CONTRIBUTION_BDT,
  PAYMENT_CURRENCY,
  PAYMENT_GATEWAY,
  PAYMENT_STATUSES,
  VERIFICATION_STATUSES,
  type PaymentStatus,
  type PaymentVerificationStatus,
} from "./payment.types";

export interface IPaymentTransaction {
  userId: string;
  contributorName: string;
  transactionId: string;
  gateway: typeof PAYMENT_GATEWAY;
  amount: number;
  currency: typeof PAYMENT_CURRENCY;
  purpose: string;
  status: PaymentStatus;
  verificationStatus: PaymentVerificationStatus;
  gatewayTransactionId: string | null;
  gatewayValidationId: string | null;
  paymentMethod: string | null;
  initiatedAt: Date;
  completedAt: Date | null;
  failedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const paymentTransactionSchema = new Schema<IPaymentTransaction>(
  {
    userId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    contributorName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    gateway: {
      type: String,
      enum: [PAYMENT_GATEWAY],
      default: PAYMENT_GATEWAY,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: MIN_CONTRIBUTION_BDT,
    },
    currency: {
      type: String,
      enum: [PAYMENT_CURRENCY],
      default: PAYMENT_CURRENCY,
      required: true,
    },
    purpose: {
      type: String,
      trim: true,
      maxlength: 160,
      default: DEFAULT_CONTRIBUTION_PURPOSE,
    },
    status: {
      type: String,
      enum: Object.values(PAYMENT_STATUSES),
      default: PAYMENT_STATUSES.PENDING,
      required: true,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(VERIFICATION_STATUSES),
      default: VERIFICATION_STATUSES.UNVERIFIED,
      required: true,
    },
    gatewayTransactionId: {
      type: String,
      trim: true,
      default: null,
    },
    gatewayValidationId: {
      type: String,
      trim: true,
      default: null,
    },
    paymentMethod: {
      type: String,
      trim: true,
      default: null,
    },
    initiatedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    failedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "payment_transactions",
  }
);

paymentTransactionSchema.index({ userId: 1, createdAt: -1 });
paymentTransactionSchema.index({ status: 1, completedAt: -1 });

export const PaymentTransactionModel: Model<IPaymentTransaction> =
  (models.PaymentTransaction as Model<IPaymentTransaction> | undefined) ??
  model<IPaymentTransaction>("PaymentTransaction", paymentTransactionSchema);
