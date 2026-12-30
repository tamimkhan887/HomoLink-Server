import type { ErrorRequestHandler } from "express";
import { isProduction } from "../config/env";
import type { ApiErrorResponse } from "../types/api";
import { AppError } from "../utils/appError";

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  let statusCode = 500;
  let message = "Internal server error";

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err instanceof SyntaxError && "body" in err) {
    statusCode = 400;
    message = "Invalid JSON payload";
  } else if (err instanceof Error && !isProduction) {
    message = err.message;
  }

  const response: ApiErrorResponse = {
    success: false,
    message,
    error: {
      path: req.originalUrl,
      method: req.method,
      ...(!isProduction && err instanceof Error ? { stack: err.stack } : {}),
    },
  };

  res.status(statusCode).json(response);
};
