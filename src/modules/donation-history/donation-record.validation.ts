import { z } from "zod";
import { VERIFICATION_STATUS_VALUES } from "./donation-record.model";

const pastOrTodayDate = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), {
    message: "Please enter a valid donation date.",
  })
  .refine(
    (v) => {
      const parsed = new Date(v);
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      return parsed.getTime() <= endOfToday.getTime();
    },
    { message: "Donation date cannot be in the future." }
  );

export const createDonationRecordSchema = z
  .object({
    requestId: z.string().trim().min(1).max(128).optional(),
    hospitalName: z.string().trim().min(2).max(200),
    district: z.string().trim().min(2).max(100),
    donationDate: pastOrTodayDate,
    unitsDonated: z.coerce.number().int().min(1).max(5).default(1),
  })
  .strict();

export const updateDonationRecordSchema = z
  .object({
    hospitalName: z.string().trim().min(2).max(200).optional(),
    district: z.string().trim().min(2).max(100).optional(),
    donationDate: pastOrTodayDate.optional(),
    unitsDonated: z.coerce.number().int().min(1).max(5).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const adminVerifyDonationSchema = z
  .object({
    verificationStatus: z.enum(["verified", "rejected"]),
  })
  .strict();

export const listDonationHistoryQuerySchema = z.object({
  verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type CreateDonationRecordInput = z.infer<
  typeof createDonationRecordSchema
>;
export type UpdateDonationRecordInput = z.infer<
  typeof updateDonationRecordSchema
>;
export type ListDonationHistoryQuery = z.infer<
  typeof listDonationHistoryQuerySchema
>;
