import type { CorsOptions } from "cors";
import { AppError } from "../utils/appError";
import { env } from "./env";

const GATEWAY_CALLBACK_ORIGINS = [
  "https://sandbox.sslcommerz.com",
  "https://securepay.sslcommerz.com",
];

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow non-browser requests (e.g., curl, server-to-server, health checks)
    if (!origin) {
      callback(null, true);
      return;
    }

    const normalized = origin.replace(/\/+$/, "");

    if (
      env.allowedOrigins.includes(normalized) ||
      GATEWAY_CALLBACK_ORIGINS.includes(normalized)
    ) {
      callback(null, true);
      return;
    }

    callback(new AppError(`Origin not allowed by CORS: ${origin}`, 403));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};
