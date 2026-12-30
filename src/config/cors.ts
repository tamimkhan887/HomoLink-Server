import type { CorsOptions } from "cors";
import { AppError } from "../utils/appError";
import { env } from "./env";

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow non-browser requests (e.g., curl, server-to-server, health checks)
    if (!origin) {
      callback(null, true);
      return;
    }

    if (env.allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(new AppError(`Origin not allowed by CORS: ${origin}`, 403));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};
