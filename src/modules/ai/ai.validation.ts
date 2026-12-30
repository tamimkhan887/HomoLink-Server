import { z } from "zod";
import { AI_LIMITS } from "./ai.types";

export const chatRequestSchema = z.object({
  conversationId: z.string().trim().min(1).max(64).optional(),
  clientMessageId: z.string().trim().min(1).max(80).optional(),
  message: z
    .string()
    .trim()
    .min(1, "Please enter a message.")
    .max(
      AI_LIMITS.MAX_MESSAGE_LENGTH,
      `Message must be ${AI_LIMITS.MAX_MESSAGE_LENGTH} characters or fewer.`
    ),
});

export const createConversationSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .default("New conversation"),
});

export const listConversationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(20),
});

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type ListConversationsQuery = z.infer<
  typeof listConversationsQuerySchema
>;
