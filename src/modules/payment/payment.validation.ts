import { z } from "zod";
import {
  DEFAULT_CONTRIBUTION_PURPOSE,
  MAX_CONTRIBUTION_BDT,
  MIN_CONTRIBUTION_BDT,
  PAYMENT_STATUSES,
} from "./payment.types";

export const initiatePaymentSchema = z.object({
  amount: z.coerce
    .number()
    .finite("Please enter a valid amount.")
    .min(
      MIN_CONTRIBUTION_BDT,
      `Minimum voluntary contribution is BDT ${MIN_CONTRIBUTION_BDT}.`
    )
    .max(
      MAX_CONTRIBUTION_BDT,
      `Maximum single voluntary contribution is BDT ${MAX_CONTRIBUTION_BDT.toLocaleString("en-US")}.`
    )
    .refine((value) => Math.round(value * 100) === value * 100, {
      message: "Amount can have at most two decimal places.",
    }),
  purpose: z
    .string()
    .trim()
    .max(160, "Purpose must be 160 characters or fewer.")
    .optional()
    .transform((value) =>
      value && value.length > 0 ? value : DEFAULT_CONTRIBUTION_PURPOSE
    ),
});

export const listPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z
    .enum([
      PAYMENT_STATUSES.PENDING,
      PAYMENT_STATUSES.SUCCESS,
      PAYMENT_STATUSES.FAILED,
      PAYMENT_STATUSES.CANCELLED,
      PAYMENT_STATUSES.EXPIRED,
    ])
    .optional(),
  search: z.string().trim().max(100).optional(),
});

export const listPublicContributionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(20).default(6),
});

export const sslcommerzCallbackSchema = z
  .object({
    tran_id: z.string().trim().min(1).max(120).optional(),
    val_id: z.string().trim().max(120).optional(),
    status: z.string().trim().max(40).optional(),
    amount: z.string().trim().max(40).optional(),
    currency: z.string().trim().max(16).optional(),
    bank_tran_id: z.string().trim().max(120).optional(),
    card_type: z.string().trim().max(80).optional(),
    store_amount: z.string().trim().max(40).optional(),
    value_a: z.string().trim().max(120).optional(),
  })
  .passthrough();

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
export type ListPublicContributionsQuery = z.infer<
  typeof listPublicContributionsQuerySchema
>;
