import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import {
  AI_LIMITS,
  HEMOLINK_SYSTEM_INSTRUCTION,
  type GeminiTurn,
} from "./ai.types";

interface GeminiCandidate {
  content?: {
    parts?: Array<{ text?: string }>;
  };
}

interface GeminiApiResponse {
  candidates?: GeminiCandidate[];
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export interface GenerateAssistantReplyInput {
  history: GeminiTurn[];
  contextBlock?: string;
}

/**
 * Calls the official Google Gemini REST v1beta generateContent endpoint.
 * Keeps GEMINI_API_KEY strictly on the backend and uses x-goog-api-key header.
 * Works with both gemma-4-26b-a4b-it and gemini-* models via GEMINI_MODEL.
 */
export async function generateAssistantReply(
  input: GenerateAssistantReplyInput
): Promise<string> {
  if (!env.geminiApiKey) {
    throw new AppError(
      "AI assistant is not configured on this server yet.",
      503
    );
  }

  const model = env.geminiModel || "gemma-4-26b-a4b-it";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const contents = input.history.map((turn, idx) => {
    const isLastUser = idx === input.history.length - 1 && turn.role === "user";
    const text =
      isLastUser && input.contextBlock
        ? `${input.contextBlock}\n\nUser question:\n${turn.text}`
        : turn.text;

    return {
      role: turn.role,
      parts: [{ text }],
    };
  });

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.geminiApiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: HEMOLINK_SYSTEM_INSTRUCTION }],
        },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: AI_LIMITS.MAX_OUTPUT_TOKENS,
        },
      }),
      signal: AbortSignal.timeout(AI_LIMITS.REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AppError(
        "Hemo Assistant took too long to respond. Please try again.",
        504
      );
    }
    throw new AppError(
      "Unable to reach Hemo Assistant right now. Please try again shortly.",
      502
    );
  }

  if (response.status === 429) {
    throw new AppError(
      "Hemo Assistant is temporarily busy due to rate limits. Please wait a moment and try again.",
      429
    );
  }

  if (!response.ok) {
    throw new AppError(
      "Hemo Assistant encountered an issue generating a response. Please try again.",
      502
    );
  }

  const data = (await response.json().catch(() => null)) as
    | GeminiApiResponse
    | null;

  const replyText = data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!replyText) {
    throw new AppError(
      "Hemo Assistant could not generate a response for that prompt. Please rephrase and try again.",
      502
    );
  }

  return replyText;
}
