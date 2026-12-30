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

export type UpsertDonorInput = z.infer<typeof upsertDonorSchema>;
export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;
