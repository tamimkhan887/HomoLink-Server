import mongoose, { Schema, type Model } from "mongoose";
import { AI_MESSAGE_ROLES, type AiMessageRole } from "./ai.types";

export interface IAiConversation {
  userId: string;
  title: string;
  messageCount: number;
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAiMessage {
  conversationId: string;
  userId: string;
  role: AiMessageRole;
  content: string;
  clientMessageId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAiRateLimitBucket {
  key: string;
  count: number;
  expiresAt: Date;
}

const aiConversationSchema = new Schema<IAiConversation>(
  {
    userId: { type: String, required: true, trim: true, index: true },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: "New conversation",
    },
    messageCount: { type: Number, required: true, default: 0, min: 0 },
    lastMessageAt: { type: Date, required: true, default: Date.now },
  },
  {
    timestamps: true,
    collection: "ai_conversations",
    strict: true,
  }
);

aiConversationSchema.index({ userId: 1, lastMessageAt: -1 });

const aiMessageSchema = new Schema<IAiMessage>(
  {
    conversationId: { type: String, required: true, trim: true, index: true },
    userId: { type: String, required: true, trim: true, index: true },
    role: {
      type: String,
      required: true,
      enum: Object.values(AI_MESSAGE_ROLES),
    },
    content: { type: String, required: true, trim: true, maxlength: 8000 },
    clientMessageId: { type: String, trim: true, default: null },
  },
  {
    timestamps: true,
    collection: "ai_messages",
    strict: true,
  }
);

aiMessageSchema.index({ conversationId: 1, createdAt: 1 });
aiMessageSchema.index(
  { userId: 1, conversationId: 1, clientMessageId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientMessageId: { $type: "string" } },
  }
);

const aiRateLimitSchema = new Schema<IAiRateLimitBucket>(
  {
    key: { type: String, required: true, unique: true, trim: true },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  {
    collection: "ai_rate_limits",
    strict: true,
  }
);

export const AiConversationModel: Model<IAiConversation> =
  (mongoose.models.AiConversation as Model<IAiConversation> | undefined) ??
  mongoose.model<IAiConversation>("AiConversation", aiConversationSchema);

export const AiMessageModel: Model<IAiMessage> =
  (mongoose.models.AiMessage as Model<IAiMessage> | undefined) ??
  mongoose.model<IAiMessage>("AiMessage", aiMessageSchema);

export const AiRateLimitModel: Model<IAiRateLimitBucket> =
  (mongoose.models.AiRateLimit as Model<IAiRateLimitBucket> | undefined) ??
  mongoose.model<IAiRateLimitBucket>("AiRateLimit", aiRateLimitSchema);
