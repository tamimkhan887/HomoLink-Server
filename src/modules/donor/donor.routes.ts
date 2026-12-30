import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import {
  requireActiveUser,
  requireDonor,
} from "../authorization/authorization.middleware";
import {
  handleGetDonorFilterMeta,
  handleGetMyDonorProfile,
  handleGetPublicDonorById,
  handleListPublicDonors,
  handleUpdateMyAvailability,
  handleUpsertMyDonorProfile,
} from "./donor.controller";

const donorRouter = Router();

// Static & private routes MUST precede dynamic /:id route
donorRouter.get("/meta/filters", handleGetDonorFilterMeta);
donorRouter.get(
  "/me",
  requireAuth,
  requireActiveUser,
  requireDonor,
  handleGetMyDonorProfile
);
donorRouter.put(
  "/me",
  requireAuth,
  requireActiveUser,
  requireDonor,
  handleUpsertMyDonorProfile
);
donorRouter.patch(
  "/me/availability",
  requireAuth,
  requireActiveUser,
  requireDonor,
  handleUpdateMyAvailability
);

// Public donor discovery routes
donorRouter.get("/", handleListPublicDonors);
donorRouter.get("/:id", handleGetPublicDonorById);

export { donorRouter };
