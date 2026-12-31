import { z } from "zod";
import { BLOOD_GROUPS } from "../../constants/blood-groups";

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name cannot be empty.")
      .max(120, "Name must be 120 characters or fewer.")
      .optional(),
    phone: z
      .string()
      .trim()
      .max(30, "Phone number must be 30 characters or fewer.")
      .optional(),
    city: z
      .string()
      .trim()
      .max(100, "City must be 100 characters or fewer.")
      .optional(),
    district: z
      .string()
      .trim()
      .max(100, "District must be 100 characters or fewer.")
      .optional(),
    upazila: z
      .string()
      .trim()
      .max(100, "Upazila must be 100 characters or fewer.")
      .optional(),
    bloodGroup: z.enum([...BLOOD_GROUPS, ""]).optional(),
    address: z
      .string()
      .trim()
      .max(300, "Address must be 300 characters or fewer.")
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one profile field to update.",
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
