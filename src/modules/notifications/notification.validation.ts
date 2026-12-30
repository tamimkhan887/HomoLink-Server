import { z } from "zod";
import { NOTIFICATION_TYPE_VALUES } from "./notification.model";

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
  unreadOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  type: z.enum(NOTIFICATION_TYPE_VALUES).optional(),
});

export const updatePreferencesSchema = z
  .object({
    donorResponses: z.boolean().optional(),
    requestStatusChanges: z.boolean().optional(),
    requestUpdates: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one preference to update.",
  });

export type ListNotificationsQuery = z.infer<
  typeof listNotificationsQuerySchema
>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
