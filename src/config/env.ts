import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const mongoUriSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
    {
      message:
        "MONGODB_URI must start with 'mongodb://' or 'mongodb+srv://'.",
    }
  );

const urlSchema = z.string().trim().url();

const envSchema = z.object({
  NODE_ENV: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.enum(["development", "production", "test"]))
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().trim().optional().default(""),
  CLIENT_URL: z.string().trim().optional().default(""),
  FRONTEND_URL: z.string().trim().optional().default(""),
  BETTER_AUTH_SECRET: z.string().trim().optional().default(""),
  BETTER_AUTH_URL: z.string().trim().optional().default(""),
  JWT_SECRET: z.string().trim().optional().default(""),
  IMGBB_API_KEY: z.string().trim().optional().default(""),
  SSLCOMMERZ_STORE_ID: z.string().trim().optional().default(""),
  SSLCOMMERZ_STORE_PASSWORD: z.string().trim().optional().default(""),
  SSLCOMMERZ_IS_LIVE: z
    .enum(["true", "false"])
    .optional()
    .default("false"),
  GEMINI_API_KEY: z.string().trim().optional().default(""),
  GEMINI_MODEL: z
    .string()
    .trim()
    .optional()
    .default("gemma-4-26b-a4b-it"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const fields = Object.keys(parsed.error.flatten().fieldErrors).join(", ");
  throw new Error(
    `Invalid environment configuration for: ${fields || "unknown fields"}.`
  );
}

const raw = parsed.data;

function parseAllowedOrigins(frontendUrl: string, clientUrl: string): string[] {
  const combined = [frontendUrl, clientUrl]
    .filter((value) => value.length > 0)
    .join(",");

  if (!combined) {
    return ["http://localhost:3000"];
  }

  const origins = combined
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0);

  return Array.from(new Set(origins));
}

/**
 * Validates MONGODB_URI presence and scheme without ever logging or returning secrets.
 */
export function assertMongoUriConfigured(uri: string = raw.MONGODB_URI): string {
  if (!uri) {
    throw new Error(
      "MONGODB_URI is required. Set it in .env (local) or Vercel Environment Variables."
    );
  }

  const check = mongoUriSchema.safeParse(uri);
  if (!check.success) {
    throw new Error(
      "Invalid MONGODB_URI format. Expected a URI starting with 'mongodb://' or 'mongodb+srv://'."
    );
  }

  return check.data;
}

/**
 * Validates Better Auth environment configuration without ever exposing secrets.
 */
export function assertAuthEnvConfigured(): {
  secret: string;
  baseUrl: string;
  trustedOrigins: string[];
} {
  if (!raw.BETTER_AUTH_SECRET || raw.BETTER_AUTH_SECRET.length < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET must be set and at least 32 characters long. Generate one with: openssl rand -base64 32"
    );
  }

  const baseUrl = raw.BETTER_AUTH_URL || `http://localhost:${raw.PORT}`;
  if (!urlSchema.safeParse(baseUrl).success) {
    throw new Error("BETTER_AUTH_URL must be a valid HTTP/HTTPS URL.");
  }

  const trustedOrigins = parseAllowedOrigins(raw.FRONTEND_URL, raw.CLIENT_URL);
  for (const origin of trustedOrigins) {
    if (!urlSchema.safeParse(origin).success) {
      throw new Error(
        "FRONTEND_URL / CLIENT_URL must contain valid HTTP/HTTPS origins."
      );
    }
  }

  return {
    secret: raw.BETTER_AUTH_SECRET,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    trustedOrigins,
  };
}

export const env = {
  nodeEnv: raw.NODE_ENV,
  port: raw.PORT,
  mongodbUri: raw.MONGODB_URI,
  clientUrl: raw.CLIENT_URL,
  frontendUrl: raw.FRONTEND_URL,
  allowedOrigins: parseAllowedOrigins(raw.FRONTEND_URL, raw.CLIENT_URL),
  betterAuthSecret: raw.BETTER_AUTH_SECRET,
  betterAuthUrl: (raw.BETTER_AUTH_URL || `http://localhost:${raw.PORT}`).replace(
    /\/+$/,
    ""
  ),
  jwtSecret: raw.JWT_SECRET,
  imgbbApiKey: raw.IMGBB_API_KEY,
  sslcommerzStoreId: raw.SSLCOMMERZ_STORE_ID,
  sslcommerzStorePassword: raw.SSLCOMMERZ_STORE_PASSWORD,
  sslcommerzIsLive: raw.SSLCOMMERZ_IS_LIVE === "true",
  geminiApiKey: raw.GEMINI_API_KEY,
  geminiModel: raw.GEMINI_MODEL || "gemma-4-26b-a4b-it",
} as const;

export const isProduction = env.nodeEnv === "production";
