import crypto from "crypto";
import mongoose from "mongoose";
import { connectDB } from "../../config/database";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import {
  PaymentTransactionModel,
  type IPaymentTransaction,
} from "./payment.model";
import {
  PAYMENT_CURRENCY,
  PAYMENT_GATEWAY,
  PAYMENT_STATUSES,
  VERIFICATION_STATUSES,
  type PaymentTransactionDTO,
  type PublicContributionDTO,
  type SSLCommerzCallbackPayload,
} from "./payment.types";
import type {
  InitiatePaymentInput,
  ListPaymentsQuery,
  ListPublicContributionsQuery,
} from "./payment.validation";
import {
  initSSLCommerzSession,
  validateSSLCommerzTransaction,
  verifyGatewayMatch,
} from "./sslcommerz.service";

interface AuthenticatedContributor {
  id: string;
  name: string;
  email: string;
}

function toDTO(
  doc: IPaymentTransaction & { _id: unknown }
): PaymentTransactionDTO {
  return {
    id: String(doc._id),
    userId: doc.userId,
    transactionId: doc.transactionId,
    gateway: doc.gateway,
    amount: doc.amount,
    currency: doc.currency,
    purpose: doc.purpose,
    status: doc.status,
    verificationStatus: doc.verificationStatus,
    paymentMethod: doc.paymentMethod ?? null,
    gatewayTransactionId: doc.gatewayTransactionId ?? null,
    gatewayValidationId: doc.gatewayValidationId ?? null,
    initiatedAt: doc.initiatedAt.toISOString(),
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
    failedAt: doc.failedAt ? doc.failedAt.toISOString() : null,
    cancelledAt: doc.cancelledAt ? doc.cancelledAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function generateTransactionId(): string {
  const random = crypto.randomBytes(6).toString("hex").toUpperCase();
  return `HL-${Date.now()}-${random}`;
}

export function getPrimaryFrontendUrl(): string {
  return env.allowedOrigins[0] ?? "https://homolink-client.vercel.app";
}

export async function initiatePayment(
  user: AuthenticatedContributor,
  input: InitiatePaymentInput
): Promise<{
  transaction: PaymentTransactionDTO;
  gatewayPageUrl: string;
}> {
  await connectDB();

  const transactionId = generateTransactionId();
  const apiBase = env.betterAuthUrl;

  const created = await PaymentTransactionModel.create({
    userId: user.id,
    contributorName: user.name.trim() || "HemoLink Supporter",
    transactionId,
    gateway: PAYMENT_GATEWAY,
    amount: input.amount,
    currency: PAYMENT_CURRENCY,
    purpose: input.purpose,
    status: PAYMENT_STATUSES.PENDING,
    verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
    initiatedAt: new Date(),
  });

  try {
    const session = await initSSLCommerzSession({
      transactionId,
      amount: input.amount,
      purpose: input.purpose,
      customerName: user.name,
      customerEmail: user.email,
      successUrl: `${apiBase}/api/payments/success`,
      failUrl: `${apiBase}/api/payments/fail`,
      cancelUrl: `${apiBase}/api/payments/cancel`,
      ipnUrl: `${apiBase}/api/payments/ipn`,
    });

    return {
      transaction: toDTO(created),
      gatewayPageUrl: session.gatewayPageUrl,
    };
  } catch (error) {
    // Atomically mark initiated record as failed if gateway session creation fails
    await PaymentTransactionModel.findOneAndUpdate(
      { _id: created._id, status: PAYMENT_STATUSES.PENDING },
      {
        $set: {
          status: PAYMENT_STATUSES.FAILED,
          verificationStatus: VERIFICATION_STATUSES.FAILED,
          failedAt: new Date(),
        },
      }
    );
    throw error;
  }
}

/**
 * Verifies a payment callback or IPN against SSLCommerz's Validation API
 * and atomically transitions the transaction out of PENDING exactly once.
 */
export async function verifyAndCompleteCallback(
  payload: SSLCommerzCallbackPayload
): Promise<{ transactionId: string; status: string }> {
  await connectDB();

  const tranId = payload.tran_id?.trim() ?? "";
  const valId = payload.val_id?.trim() ?? "";

  if (!tranId) {
    throw new AppError("Missing transaction identifier.", 400);
  }

  const existing = await PaymentTransactionModel.findOne({
    transactionId: tranId,
  });
  if (!existing) {
    return { transactionId: tranId, status: "NOT_FOUND" };
  }

  // Idempotent: already finalized
  if (existing.status !== PAYMENT_STATUSES.PENDING) {
    return { transactionId: existing.transactionId, status: existing.status };
  }

  if (!valId) {
    return { transactionId: existing.transactionId, status: PAYMENT_STATUSES.PENDING };
  }

  const validation = await validateSSLCommerzTransaction(valId);
  const matched = verifyGatewayMatch(
    {
      transactionId: existing.transactionId,
      amount: existing.amount,
      currency: existing.currency,
    },
    validation
  );

  if (matched) {
    const updated = await PaymentTransactionModel.findOneAndUpdate(
      { transactionId: existing.transactionId, status: PAYMENT_STATUSES.PENDING },
      {
        $set: {
          status: PAYMENT_STATUSES.SUCCESS,
          verificationStatus: VERIFICATION_STATUSES.VERIFIED,
          gatewayTransactionId: validation.bankTransactionId,
          gatewayValidationId: validation.validationId ?? valId,
          paymentMethod: validation.paymentMethod,
          completedAt: new Date(),
        },
      },
      { new: true }
    );
    return {
      transactionId: existing.transactionId,
      status: updated?.status ?? PAYMENT_STATUSES.SUCCESS,
    };
  }

  const updated = await PaymentTransactionModel.findOneAndUpdate(
    { transactionId: existing.transactionId, status: PAYMENT_STATUSES.PENDING },
    {
      $set: {
        status: PAYMENT_STATUSES.FAILED,
        verificationStatus: VERIFICATION_STATUSES.FAILED,
        gatewayValidationId: validation.validationId ?? valId,
        failedAt: new Date(),
      },
    },
    { new: true }
  );

  return {
    transactionId: existing.transactionId,
    status: updated?.status ?? PAYMENT_STATUSES.FAILED,
  };
}

export async function markCallbackFailed(
  payload: SSLCommerzCallbackPayload
): Promise<{ transactionId: string; status: string }> {
  await connectDB();
  const tranId = payload.tran_id?.trim() ?? "";
  if (!tranId) {
    return { transactionId: "", status: PAYMENT_STATUSES.FAILED };
  }

  const existing = await PaymentTransactionModel.findOne({
    transactionId: tranId,
  });
  if (!existing) {
    return { transactionId: tranId, status: "NOT_FOUND" };
  }
  if (existing.status !== PAYMENT_STATUSES.PENDING) {
    return { transactionId: tranId, status: existing.status };
  }

  await PaymentTransactionModel.findOneAndUpdate(
    { transactionId: tranId, status: PAYMENT_STATUSES.PENDING },
    {
      $set: {
        status: PAYMENT_STATUSES.FAILED,
        verificationStatus: VERIFICATION_STATUSES.FAILED,
        failedAt: new Date(),
      },
    }
  );

  return { transactionId: tranId, status: PAYMENT_STATUSES.FAILED };
}

export async function markCallbackCancelled(
  payload: SSLCommerzCallbackPayload
): Promise<{ transactionId: string; status: string }> {
  await connectDB();
  const tranId = payload.tran_id?.trim() ?? "";
  if (!tranId) {
    return { transactionId: "", status: PAYMENT_STATUSES.CANCELLED };
  }

  const existing = await PaymentTransactionModel.findOne({
    transactionId: tranId,
  });
  if (!existing) {
    return { transactionId: tranId, status: "NOT_FOUND" };
  }
  if (existing.status !== PAYMENT_STATUSES.PENDING) {
    return { transactionId: tranId, status: existing.status };
  }

  await PaymentTransactionModel.findOneAndUpdate(
    { transactionId: tranId, status: PAYMENT_STATUSES.PENDING },
    {
      $set: {
        status: PAYMENT_STATUSES.CANCELLED,
        cancelledAt: new Date(),
      },
    }
  );

  return { transactionId: tranId, status: PAYMENT_STATUSES.CANCELLED };
}

export async function listPublicContributions(
  query: ListPublicContributionsQuery
): Promise<{
  data: PublicContributionDTO[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    totalAmount: number;
  };
}> {
  await connectDB();
  const filter = {
    status: PAYMENT_STATUSES.SUCCESS,
    verificationStatus: VERIFICATION_STATUSES.VERIFIED,
  };

  const [docs, total, sumAgg] = await Promise.all([
    PaymentTransactionModel.find(filter)
      .sort({ completedAt: -1, createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .select("contributorName amount currency purpose completedAt createdAt")
      .lean(),
    PaymentTransactionModel.countDocuments(filter),
    PaymentTransactionModel.aggregate<{ totalAmount: number }>([
      { $match: filter },
      { $group: { _id: null, totalAmount: { $sum: "$amount" } } },
    ]),
  ]);

  return {
    data: docs.map((doc) => ({
      id: String(doc._id),
      contributorName: doc.contributorName,
      amount: doc.amount,
      currency: doc.currency,
      purpose: doc.purpose,
      completedAt: (doc.completedAt ?? doc.createdAt).toISOString(),
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
      totalAmount: sumAgg[0]?.totalAmount ?? 0,
    },
  };
}

export async function listMyPayments(
  userId: string,
  query: ListPaymentsQuery
): Promise<{
  data: PaymentTransactionDTO[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}> {
  await connectDB();
  const filter: Record<string, unknown> = { userId };
  if (query.status) {
    filter.status = query.status;
  }

  const [docs, total] = await Promise.all([
    PaymentTransactionModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    PaymentTransactionModel.countDocuments(filter),
  ]);

  return {
    data: docs.map((doc) => toDTO(doc)),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getPaymentById(
  idOrTranId: string,
  requester: { userId: string; role: string }
): Promise<PaymentTransactionDTO> {
  await connectDB();

  const isObjectId = mongoose.Types.ObjectId.isValid(idOrTranId);
  const doc = await PaymentTransactionModel.findOne(
    isObjectId
      ? { $or: [{ _id: idOrTranId }, { transactionId: idOrTranId }] }
      : { transactionId: idOrTranId }
  ).lean();

  if (!doc) {
    throw new AppError("Payment transaction not found.", 404);
  }

  if (doc.userId !== requester.userId && requester.role !== "admin") {
    throw new AppError("You do not have permission to view this payment.", 403);
  }

  return toDTO(doc);
}

export async function listAdminPayments(query: ListPaymentsQuery): Promise<{
  data: Array<PaymentTransactionDTO & { contributorName: string }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    verifiedTotalAmount: number;
  };
}> {
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (query.status) {
    filter.status = query.status;
  }
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ transactionId: regex }, { contributorName: regex }];
  }

  const [docs, total, sumAgg] = await Promise.all([
    PaymentTransactionModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    PaymentTransactionModel.countDocuments(filter),
    PaymentTransactionModel.aggregate<{ totalAmount: number }>([
      {
        $match: {
          status: PAYMENT_STATUSES.SUCCESS,
          verificationStatus: VERIFICATION_STATUSES.VERIFIED,
        },
      },
      { $group: { _id: null, totalAmount: { $sum: "$amount" } } },
    ]),
  ]);

  return {
    data: docs.map((doc) => ({
      ...toDTO(doc),
      contributorName: doc.contributorName,
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
      verifiedTotalAmount: sumAgg[0]?.totalAmount ?? 0,
    },
  };
}
