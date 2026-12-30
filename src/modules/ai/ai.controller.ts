import type { RequestHandler } from "express";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import {
  createConversation,
  deleteConversation,
  getConversationWithMessages,
  listConversations,
  sendChatMessage,
} from "./ai.service";
import { AI_SUGGESTED_PROMPTS } from "./ai.types";
import {
  chatRequestSchema,
  createConversationSchema,
  listConversationsQuerySchema,
} from "./ai.validation";

export const handleGetSuggestions: RequestHandler = (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Suggested prompts retrieved successfully.",
    data: AI_SUGGESTED_PROMPTS,
  });
};

export const handleChat: RequestHandler = catchAsync(async (req, res) => {
  const userId = req.auth?.user.id;
  if (!userId) throw new AppError("Authentication required.", 401);

  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(
      parsed.error.issues[0]?.message ?? "Invalid chat request.",
      400
    );
  }

  const data = await sendChatMessage(userId, parsed.data);
  res.status(200).json({
    success: true,
    message: "Assistant response generated successfully.",
    data,
  });
});

export const handleListConversations: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required.", 401);

    const parsed = listConversationsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError("Invalid pagination parameters.", 400);
    }

    const result = await listConversations(userId, parsed.data);
    res.status(200).json({
      success: true,
      message: "Conversations retrieved successfully.",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleCreateConversation: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required.", 401);

    const parsed = createConversationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new AppError("Invalid conversation payload.", 400);
    }

    const data = await createConversation(userId, parsed.data.title);
    res.status(201).json({
      success: true,
      message: "Conversation created successfully.",
      data,
    });
  }
);

export const handleGetConversation: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required.", 401);

    const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
    const data = await getConversationWithMessages(userId, id);

    res.status(200).json({
      success: true,
      message: "Conversation retrieved successfully.",
      data,
    });
  }
);

export const handleDeleteConversation: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required.", 401);

    const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
    await deleteConversation(userId, id);

    res.status(200).json({
      success: true,
      message: "Conversation deleted successfully.",
    });
  }
);
