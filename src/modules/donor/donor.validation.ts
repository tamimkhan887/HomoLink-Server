import { z } from "zod";
import {
  BLOOD_GROUPS,
  DONOR_AVAILABILITY_VALUES,
} from "../../constants/blood-groups";

const pastOrTodayDate = z
  .string()
  .trim()
  .refine(
    (value) => {
      const parsed = new Date(value);
      return !Number.isNaN(parsed.getTime());
    },
    { message: "Please enter a valid date." }
  )
  .refine(
    (value) => {
      const parsed = new Date(value);
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      return parsed.getTime() <= endOfToday.getTime();
    },
    { message: "Last donation date cannot be in the future." }
  );

export const upsertDonorSchema = z
  .object({
    bloodGroup: z.enum(BLOOD_GROUPS),
    availability: z.enum(DONOR_AVAILABILITY_VALUES).default("available"),
    lastDonationDate: pastOrTodayDate.nullable().optional(),
  })
  .strict();

export const updateAvailabilitySchema = z
  .object({
    availability: z.enum(DONOR_AVAILABILITY_VALUES),
  })
  .strict();

export const publicDonorQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(80, "Search query must be 80 characters or fewer.")
    .optional(),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  district: z
    .string()
    .trim()
    .max(80, "District must be 80 characters or fewer.")
    .optional(),
  available: z
    .enum(["true", "false"])
    .transform((val) => val === "true")
    .optional(),
  page: z.coerce
    .number()
    .int("Page must be a whole number.")
    .min(1, "Page must be at least 1.")
    .default(1),
  limit: z.coerce
    .number()
    .int("Limit must be a whole number.")
    .min(1, "Limit must be at least 1.")
    .max(50, "Limit cannot exceed 50.")
    .default(12),
});

export const donorIdParamSchema = z
  .string()
  .trim()
  .min(1, "Donor ID is required.")
  .max(128, "Invalid donor ID.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid donor ID format.");

/**
 * Escapes special regex metacharacters to prevent unsafe regex construction.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type UpsertDonorInput = z.infer<typeof upsertDonorSchema>;
export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;
export type PublicDonorQuery = z.infer<typeof publicDonorQuerySchema>;
