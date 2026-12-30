import { z } from "zod";

export const updateProfileSchema = z
  .object({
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
