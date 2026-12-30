import type { RequestHandler } from "express";
import type { ApiErrorResponse } from "../types/api";

export const notFoundHandler: RequestHandler = (req, res) => {
  const response: ApiErrorResponse = {
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    error: {
      path: req.originalUrl,
      method: req.method,
    },
  };

  res.status(404).json(response);
};
