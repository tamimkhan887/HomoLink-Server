import { z } from "zod";
import { BLOOD_GROUPS } from "../../constants/blood-groups";
import {
  REQUEST_STATUSES,
  REQUEST_STATUS_VALUES,
  type RequestStatus,
} from "./donation-request.model";

const ALLOWED_TRANSITIONS: Record<RequestStatus, readonly RequestStatus[]> = {
  [REQUEST_STATUSES.PENDING]: [
    REQUEST_STATUSES.IN_PROGRESS,
    REQUEST_STATUSES.CANCELED,
  ],
  [REQUEST_STATUSES.IN_PROGRESS]: [
    REQUEST_STATUSES.DONE,
    REQUEST_STATUSES.CANCELED,
  ],
  [REQUEST_STATUSES.DONE]: [],
  [REQUEST_STATUSES.CANCELED]: [],
};

export function isAllowedStatusTransition(
  current: RequestStatus,
  next: RequestStatus
): boolean {
  return ALLOWED_TRANSITIONS[current].includes(next);
}

const todayOrFutureDate = z
  .string()
  .trim()
  .refine(
    (value) => !Number.isNaN(new Date(value).getTime()),
    { message: "Please provide a valid donation date." }
  )
  .refine(
    (value) => {
      const parsed = new Date(value);
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      return parsed.getTime() >= startOfToday.getTime();
    },
    { message: "Donation date cannot be in the past." }
  );

export const createRequestSchema = z
  .object({
    recipientName: z.string().trim().min(2).max(120),
    bloodGroup: z.enum(BLOOD_GROUPS),
    unitsRequired: z.coerce.number().int().min(1).max(10).default(1),
    hospitalName: z.string().trim().min(2).max(200),
    district: z.string().trim().min(2).max(100),
    upazila: z.string().trim().min(2).max(100),
    fullAddress: z.string().trim().min(3).max(300),
    donationDate: todayOrFutureDate,
    donationTime: z.string().trim().min(1).max(20),
    requestMessage: z.string().trim().max(1000).optional().default(""),
  })
  .strict();

export const updateRequestSchema = z
  .object({
    recipientName: z.string().trim().min(2).max(120).optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    unitsRequired: z.coerce.number().int().min(1).max(10).optional(),
    hospitalName: z.string().trim().min(2).max(200).optional(),
    district: z.string().trim().min(2).max(100).optional(),
    upazila: z.string().trim().min(2).max(100).optional(),
    fullAddress: z.string().trim().min(3).max(300).optional(),
    donationDate: todayOrFutureDate.optional(),
    donationTime: z.string().trim().min(1).max(20).optional(),
    requestMessage: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const statusTransitionSchema = z
  .object({
    status: z.enum(REQUEST_STATUS_VALUES),
  })
  .strict();

export const listRequestsQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  district: z.string().trim().max(80).optional(),
  status: z.enum(REQUEST_STATUS_VALUES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export function escapeRequestRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type UpdateRequestInput = z.infer<typeof updateRequestSchema>;
export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;
