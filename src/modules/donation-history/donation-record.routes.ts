import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import {
  requireActiveUser,
  requireDonor,
} from "../authorization/authorization.middleware";
import {
  handleCreateDonation,
  handleGetDonationById,
  handleGetMyDonationStats,
  handleListMyDonations,
  handleUpdateDonation,
} from "./donation-record.controller";

const donationRecordRouter = Router();

donationRecordRouter.use(requireAuth, requireActiveUser);

// Static routes before dynamic /:id
donationRecordRouter.get("/my", requireDonor, handleListMyDonations);
donationRecordRouter.get("/stats/me", requireDonor, handleGetMyDonationStats);
donationRecordRouter.post("/", requireDonor, handleCreateDonation);
donationRecordRouter.get("/:id", handleGetDonationById);
donationRecordRouter.patch("/:id", handleUpdateDonation);

export { donationRecordRouter };
