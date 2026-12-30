import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import {
  requireActiveUser,
  requireDonor,
} from "../authorization/authorization.middleware";
import {
  handleGetMyDonorProfile,
  handleUpdateMyAvailability,
  handleUpsertMyDonorProfile,
} from "./donor.controller";

const donorRouter = Router();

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

export { donorRouter };
