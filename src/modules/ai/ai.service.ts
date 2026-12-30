import mongoose from "mongoose";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import { buildApprovedHemoLinkContext } from "./ai-context.service";
import {
  AiConversationModel,
  AiMessageModel,
  AiRateLimitModel,
  type IAiConversation,
  type IAiMessage,
} from "./ai.model";
import {
  AI_LIMITS,
  AI_MESSAGE_ROLES,
  type AiConversationDTO,
  type AiMessageDTO,
  type GeminiTurn,
} from "./ai.types";
import type {
  ChatRequestInput,
  ListConversationsQuery,
} from "./ai.validation";
import { generateAssistantReply } from "./gemini.service";

function toConversationDTO(
  doc: IAiConversation & { _id: unknown }
): AiConversationDTO {
  return {
    id: String(doc._id),
    userId: doc.userId,
    title: doc.title,
    messageCount: doc.messageCount,
    lastMessageAt: doc.lastMessageAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toMessageDTO(doc: IAiMessage & { _id: unknown }): AiMessageDTO {
  return {
    id: String(doc._id),
    conversationId: doc.conversationId,
    role: doc.role,
    content: doc.content,
    createdAt: doc.createdAt.toISOString(),
  };
}

function deriveTitle(message: string): string {
  const cleaned = message.replace(/\s+/g, " ").trim();
  if (cleaned.length <= 56) return cleaned;
  return `${cleaned.slice(0, 53).trimEnd()}...`;
}

/**
 * Serverless-compatible persistent rate limiter backed by MongoDB TTL collection.
 */
export async function enforceRateLimit(
  bucketName: string,
  userId: string,
  maxRequests: number,
  windowMs: number
): Promise<void> {
  const windowId = Math.floor(Date.now() / windowMs);
  const key = `${bucketName}:${userId}:${windowId}`;
  const expiresAt = new Date((windowId + 1) * windowMs + 60_000);

  const bucket = await AiRateLimitModel.findOneAndUpdate(
    { key },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt },
    },
    { upsert: true, new: true }
  ).lean();

  if (bucket && bucket.count > maxRequests) {
    throw new AppError(
      "You have sent too many assistant requests recently. Please wait a few minutes and try again.",
      429
    );
  }
}

export async function createConversation(
  userId: string,
  title: string
): Promise<AiConversationDTO> {
  await connectDB();
  await enforceRateLimit(
    "ai_conv_create",
    userId,
    AI_LIMITS.CONVERSATION_RATE_LIMIT_MAX,
    AI_LIMITS.RATE_LIMIT_WINDOW_MS
  );

  const doc = await AiConversationModel.create({
    userId,
    title: title.trim() || "New conversation",
    messageCount: 0,
    lastMessageAt: new Date(),
  });

  return toConversationDTO(doc);
}

export async function listConversations(
  userId: string,
  query: ListConversationsQuery
): Promise<{
  data: AiConversationDTO[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}> {
  await connectDB();
  const filter = { userId };

  const [docs, total] = await Promise.all([
    AiConversationModel.find(filter)
      .sort({ lastMessageAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    AiConversationModel.countDocuments(filter),
  ]);

  return {
    data: docs.map((doc) => toConversationDTO(doc)),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getConversationWithMessages(
  userId: string,
  conversationId: string
): Promise<{
  conversation: AiConversationDTO;
  messages: AiMessageDTO[];
}> {
  await connectDB();
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    throw new AppError("Invalid conversation identifier.", 400);
  }

  const conversation = await AiConversationModel.findById(conversationId).lean();
  if (!conversation) {
    throw new AppError("Conversation not found.", 404);
  }
  if (conversation.userId !== userId) {
    throw new AppError("You do not have access to this conversation.", 403);
  }

  const messages = await AiMessageModel.find({
    conversationId: String(conversation._id),
    userId,
  })
    .sort({ createdAt: 1 })
    .limit(AI_LIMITS.MAX_MESSAGES_PER_CONVERSATION)
    .lean();

  return {
    conversation: toConversationDTO(conversation),
    messages: messages.map((msg) => toMessageDTO(msg)),
  };
}

export async function deleteConversation(
  userId: string,
  conversationId: string
): Promise<void> {
  await connectDB();
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    throw new AppError("Invalid conversation identifier.", 400);
  }

  const conversation = await AiConversationModel.findById(conversationId).lean();
  if (!conversation) {
    throw new AppError("Conversation not found.", 404);
  }
  if (conversation.userId !== userId) {
    throw new AppError("You do not have access to delete this conversation.", 403);
  }

  await Promise.all([
    AiMessageModel.deleteMany({ conversationId: String(conversation._id), userId }),
    AiConversationModel.deleteOne({ _id: conversation._id, userId }),
  ]);
}

export interface ChatReplyGenerator {
  (input: { history: GeminiTurn[]; contextBlock?: string }): Promise<string>;
}

export async function sendChatMessage(
  userId: string,
  input: ChatRequestInput,
  replyGenerator: ChatReplyGenerator = generateAssistantReply
): Promise<{
  conversationId: string;
  conversation: AiConversationDTO;
  userMessage: AiMessageDTO;
  message: AiMessageDTO;
}> {
  await connectDB();

  await enforceRateLimit(
    "ai_chat",
    userId,
    AI_LIMITS.RATE_LIMIT_MAX_REQUESTS,
    AI_LIMITS.RATE_LIMIT_WINDOW_MS
  );

  // Locate or create owned conversation
  let conversationDoc: (IAiConversation & { _id: mongoose.Types.ObjectId }) | null;

  if (input.conversationId) {
    if (!mongoose.Types.ObjectId.isValid(input.conversationId)) {
      throw new AppError("Invalid conversation identifier.", 400);
    }
    conversationDoc = await AiConversationModel.findById(
      input.conversationId
    ).lean();
    if (!conversationDoc) {
      throw new AppError("Conversation not found.", 404);
    }
    if (conversationDoc.userId !== userId) {
      throw new AppError("You do not have access to this conversation.", 403);
    }
    if (conversationDoc.messageCount >= AI_LIMITS.MAX_MESSAGES_PER_CONVERSATION) {
      throw new AppError(
        "This conversation has reached its message limit. Please start a new conversation.",
        400
      );
    }
  } else {
    const created = await AiConversationModel.create({
      userId,
      title: deriveTitle(input.message),
      messageCount: 0,
      lastMessageAt: new Date(),
    });
    conversationDoc = created.toObject() as IAiConversation & {
      _id: mongoose.Types.ObjectId;
    };
  }

  const conversationId = String(conversationDoc._id);

  // Duplicate client submission check
  if (input.clientMessageId) {
    const duplicate = await AiMessageModel.findOne({
      userId,
      conversationId,
      clientMessageId: input.clientMessageId,
    }).lean();

    if (duplicate) {
      const nextAssistant = await AiMessageModel.findOne({
        userId,
        conversationId,
        role: AI_MESSAGE_ROLES.ASSISTANT,
        createdAt: { $gte: duplicate.createdAt },
      })
        .sort({ createdAt: 1 })
        .lean();

      if (nextAssistant) {
        return {
          conversationId,
          conversation: toConversationDTO(conversationDoc),
          userMessage: toMessageDTO(duplicate),
          message: toMessageDTO(nextAssistant),
        };
      }
      throw new AppError("This message is already being processed.", 409);
    }
  }

  // Load bounded recent history BEFORE generating reply
  const recentDocs = await AiMessageModel.find({ conversationId, userId })
    .sort({ createdAt: -1 })
    .limit(AI_LIMITS.MAX_HISTORY_MESSAGES_FOR_MODEL - 1)
    .lean();

  const history: GeminiTurn[] = [
    ...recentDocs.reverse().map((m) => ({
      role: (m.role === AI_MESSAGE_ROLES.ASSISTANT ? "model" : "user") as
        | "user"
        | "model",
      text: m.content,
    })),
    { role: "user", text: input.message },
  ];

  // Retrieve approved minimal HemoLink context
  const contextBlock = await buildApprovedHemoLinkContext(userId, input.message);

  // Call Gemini (before persisting user message so failed calls don't pollute history)
  const assistantText = await replyGenerator({
    history,
    contextBlock: contextBlock || undefined,
  });

  const now = new Date();
  const userMessageDoc = await AiMessageModel.create({
    conversationId,
    userId,
    role: AI_MESSAGE_ROLES.USER,
    content: input.message,
    clientMessageId: input.clientMessageId ?? null,
    createdAt: now,
  });

  const assistantMessageDoc = await AiMessageModel.create({
    conversationId,
    userId,
    role: AI_MESSAGE_ROLES.ASSISTANT,
    content: assistantText,
    clientMessageId: null,
    createdAt: new Date(now.getTime() + 1),
  });

  const updatedConv = await AiConversationModel.findOneAndUpdate(
    { _id: conversationDoc._id, userId },
    {
      $inc: { messageCount: 2 },
      $set: { lastMessageAt: new Date(now.getTime() + 1) },
    },
    { new: true }
  ).lean();

  return {
    conversationId,
    conversation: toConversationDTO(updatedConv ?? conversationDoc),
    userMessage: toMessageDTO(userMessageDoc),
    message: toMessageDTO(assistantMessageDoc),
  };
}
