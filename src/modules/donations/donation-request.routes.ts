import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import { requireActiveUser } from "../authorization/authorization.middleware";
import {
  handleCreateRequest,
  handleGetRequestById,
  handleListMyRequests,
  handleListMyResponses,
  handleListPublicRequests,
  handleRespondToRequest,
  handleStatusTransition,
  handleUpdateRequest,
} from "./donation-request.controller";

const donationRequestRouter = Router();

// Static authenticated routes MUST precede dynamic /:id
donationRequestRouter.get(
  "/my",
  requireAuth,
  requireActiveUser,
  handleListMyRequests
);
donationRequestRouter.get(
  "/my-responses",
  requireAuth,
  requireActiveUser,
  handleListMyResponses
);

donationRequestRouter.get("/", handleListPublicRequests);
donationRequestRouter.post(
  "/",
  requireAuth,
  requireActiveUser,
  handleCreateRequest
);

donationRequestRouter.get("/:id", handleGetRequestById);
donationRequestRouter.patch(
  "/:id",
  requireAuth,
  requireActiveUser,
  handleUpdateRequest
);
donationRequestRouter.patch(
  "/:id/status",
  requireAuth,
  requireActiveUser,
  handleStatusTransition
);
donationRequestRouter.post(
  "/:id/respond",
  requireAuth,
  requireActiveUser,
  handleRespondToRequest
);

export { donationRequestRouter };
