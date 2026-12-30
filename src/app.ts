import cors from "cors";
import express, { type Express } from "express";
import morgan from "morgan";
import { corsOptions } from "./config/cors";
import { isProduction } from "./config/env";
import { errorHandler } from "./middlewares/error-handler";
import { notFoundHandler } from "./middlewares/not-found";
import { healthRouter } from "./modules/health/health.route";

function createApp(): Express {
  const application = express();

  application.disable("x-powered-by");
  application.use(cors(corsOptions));
  application.use(express.json({ limit: "1mb" }));
  application.use(express.urlencoded({ extended: true }));
  application.use(morgan(isProduction ? "combined" : "dev"));

  application.use("/api/health", healthRouter);

  // Future feature routers will be mounted here under /api/v1/*

  application.use(notFoundHandler);
  application.use(errorHandler);

  return application;
}

export const app = createApp();
export default app;
