import dotenv from "dotenv";

dotenv.config();

type NodeEnv = "development" | "production" | "test";

function parseNodeEnv(value: string | undefined): NodeEnv {
  if (value === "production" || value === "test") {
    return value;
  }
  return "development";
}

function parsePort(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 5000;
}

function parseAllowedOrigins(clientUrl: string | undefined): string[] {
  if (!clientUrl) {
    return ["http://localhost:3000"];
  }

  return clientUrl
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export const env = {
  nodeEnv: parseNodeEnv(process.env.NODE_ENV),
  port: parsePort(process.env.PORT),
  mongodbUri: process.env.MONGODB_URI?.trim() ?? "",
  clientUrl: process.env.CLIENT_URL?.trim() ?? "",
  allowedOrigins: parseAllowedOrigins(process.env.CLIENT_URL),
  betterAuthSecret: process.env.BETTER_AUTH_SECRET?.trim() ?? "",
  betterAuthUrl: process.env.BETTER_AUTH_URL?.trim() ?? "",
  jwtSecret: process.env.JWT_SECRET?.trim() ?? "",
  imgbbApiKey: process.env.IMGBB_API_KEY?.trim() ?? "",
  sslcommerzStoreId: process.env.SSLCOMMERZ_STORE_ID?.trim() ?? "",
  sslcommerzStorePassword: process.env.SSLCOMMERZ_STORE_PASSWORD?.trim() ?? "",
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() ?? "",
} as const;

export const isProduction = env.nodeEnv === "production";
