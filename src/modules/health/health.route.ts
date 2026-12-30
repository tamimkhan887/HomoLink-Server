import { Router } from "express";
import {
  connectDB,
  getDatabaseStatus,
  isDatabaseConnected,
  type DatabaseStatus,
} from "../../config/database";
import { env } from "../../config/env";
import type { ApiErrorResponse, ApiSuccessResponse } from "../../types/api";
import { catchAsync } from "../../utils/catchAsync";

interface DatabaseHealthPayload {
  database: DatabaseStatus;
}

const healthRouter = Router();

/**
 * Lightweight liveness endpoint.
 * Intentionally independent from MongoDB connectivity.
 */
healthRouter.get("/", (_req, res) => {
  const response: ApiSuccessResponse = {
    success: true,
    message: "Blood Donation API is running",
  };

  res.status(200).json(response);
});

/**
 * Database readiness endpoint.
 * Returns 200 when MongoDB is connected, 503 when unavailable.
 * Never exposes DB names, URIs, credentials, IPs, or stack traces.
 */
healthRouter.get(
  "/db",
  catchAsync(async (_req, res) => {
    if (!isDatabaseConnected() && env.mongodbUri) {
      try {
        await connectDB();
      } catch (error) {
        const errorName = error instanceof Error ? error.name : "UnknownError";
        console.error(`[health/db] Database readiness check failed (${errorName}).`);
      }
    }

    if (isDatabaseConnected()) {
      const response: ApiSuccessResponse<DatabaseHealthPayload> = {
        success: true,
        message: "Database connection is healthy",
        data: { database: "connected" },
      };
      res.status(200).json(response);
      return;
    }

    const status = getDatabaseStatus();
    const response: ApiErrorResponse<DatabaseHealthPayload> = {
      success: false,
      message: "Database connection is unavailable",
      data: { database: status === "connected" ? "disconnected" : status },
    };
    res.status(503).json(response);
  })
);

export { healthRouter };
