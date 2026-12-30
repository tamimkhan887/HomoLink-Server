import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import { requireActiveUser } from "../authorization/authorization.middleware";
import {
  handleGetPaymentById,
  handleInitiatePayment,
  handleListMyPayments,
  handleListPublicContributions,
  handlePaymentCancel,
  handlePaymentFail,
  handlePaymentIpn,
  handlePaymentSuccess,
} from "./payment.controller";

const paymentRouter = Router();

// Public verified contribution listing
paymentRouter.get("/public", handleListPublicContributions);

// SSLCommerz gateway callbacks (verified server-to-server)
paymentRouter.post("/success", handlePaymentSuccess);
paymentRouter.post("/fail", handlePaymentFail);
paymentRouter.post("/cancel", handlePaymentCancel);
paymentRouter.post("/ipn", handlePaymentIpn);

// Authenticated user routes
paymentRouter.post(
  "/initiate",
  requireAuth,
  requireActiveUser,
  handleInitiatePayment
);
paymentRouter.get("/my", requireAuth, requireActiveUser, handleListMyPayments);
paymentRouter.get("/:id", requireAuth, requireActiveUser, handleGetPaymentById);

export { paymentRouter };
