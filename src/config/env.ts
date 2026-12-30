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

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().trim().optional().default(""),
  CLIENT_URL: z.string().trim().optional().default(""),
  BETTER_AUTH_SECRET: z.string().trim().optional().default(""),
  BETTER_AUTH_URL: z.string().trim().optional().default(""),
  JWT_SECRET: z.string().trim().optional().default(""),
  IMGBB_API_KEY: z.string().trim().optional().default(""),
  SSLCOMMERZ_STORE_ID: z.string().trim().optional().default(""),
  SSLCOMMERZ_STORE_PASSWORD: z.string().trim().optional().default(""),
  GEMINI_API_KEY: z.string().trim().optional().default(""),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const fields = Object.keys(parsed.error.flatten().fieldErrors).join(", ");
  throw new Error(
    `Invalid environment configuration for: ${fields || "unknown fields"}.`
  );
}

const raw = parsed.data;

function parseAllowedOrigins(clientUrl: string): string[] {
  if (!clientUrl) {
    return ["http://localhost:3000"];
  }

  return clientUrl
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/**
 * Validates MONGODB_URI presence and scheme without ever logging or returning secrets.
 * Call this before initiating a database connection.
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

export const env = {
  nodeEnv: raw.NODE_ENV,
  port: raw.PORT,
  mongodbUri: raw.MONGODB_URI,
  clientUrl: raw.CLIENT_URL,
  allowedOrigins: parseAllowedOrigins(raw.CLIENT_URL),
  betterAuthSecret: raw.BETTER_AUTH_SECRET,
  betterAuthUrl: raw.BETTER_AUTH_URL,
  jwtSecret: raw.JWT_SECRET,
  imgbbApiKey: raw.IMGBB_API_KEY,
  sslcommerzStoreId: raw.SSLCOMMERZ_STORE_ID,
  sslcommerzStorePassword: raw.SSLCOMMERZ_STORE_PASSWORD,
  geminiApiKey: raw.GEMINI_API_KEY,
} as const;

export const isProduction = env.nodeEnv === "production";
