import cors from "cors";
import express, { type Express } from "express";
import morgan from "morgan";
import { corsOptions } from "./config/cors";
import { isProduction } from "./config/env";
import { errorHandler } from "./middlewares/error-handler";
import { notFoundHandler } from "./middlewares/not-found";
import type { ApiSuccessResponse } from "./types/api";

function createApp(): Express {
  const application = express();

  application.disable("x-powered-by");
  application.use(cors(corsOptions));
  application.use(express.json({ limit: "1mb" }));
  application.use(express.urlencoded({ extended: true }));
  application.use(morgan(isProduction ? "combined" : "dev"));

  application.get("/api/health", (_req, res) => {
    const response: ApiSuccessResponse = {
      success: true,
      message: "Blood Donation API is running",
    };

    res.status(200).json(response);
  });

  // Future feature routers will be mounted here under /api/v1/*

  application.use(notFoundHandler);
  application.use(errorHandler);

  return application;
}

export const app = createApp();
export default app;
