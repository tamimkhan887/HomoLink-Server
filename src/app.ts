import cors from "cors";
import express, { type Express } from "express";
import morgan from "morgan";
import { corsOptions } from "./config/cors";
import { isProduction } from "./config/env";
import { errorHandler } from "./middlewares/error-handler";
import { notFoundHandler } from "./middlewares/not-found";
import { adminRouter } from "./modules/admin/admin.routes";
import { aiRouter } from "./modules/ai/ai.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { authorizationRouter } from "./modules/authorization/authorization.routes";
import { contactRouter } from "./modules/contact/contact.routes";
import { donationRecordRouter } from "./modules/donation-history/donation-record.routes";
import { donationRequestRouter } from "./modules/donations/donation-request.routes";
import { donorRouter } from "./modules/donor/donor.routes";
import { healthRouter } from "./modules/health/health.route";
import { notificationRouter } from "./modules/notifications/notification.routes";
import { paymentRouter } from "./modules/payment/payment.routes";
import { profileRouter } from "./modules/profile/profile.routes";
import { dashboardRouter } from "./modules/statistics/donor-dashboard.routes";
import { catchAsync } from "./utils/catchAsync";

function createApp(): Express {
  const application = express();

  application.disable("x-powered-by");
  application.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  application.use(cors(corsOptions));
  application.use(morgan(isProduction ? "combined" : "dev"));

  /**
   * Better Auth official Express 5 integration.
   * Dynamically imported inside the handler so Vercel CommonJS cold starts
   * never fail before Express initializes (e.g. /api/health).
   * MUST be mounted BEFORE express.json() so raw request bodies remain intact.
   */
  application.all(
    "/api/auth/{*splat}",
    catchAsync(async (req, res) => {
      const [{ toNodeHandler }, { getAuth }] = await Promise.all([
        import("better-auth/node"),
        import("./config/auth.js"),
      ]);
      const auth = await getAuth();
      const handler = toNodeHandler(auth);
      await handler(req, res);
    })
  );

  // Body parsers apply to application routes mounted after Better Auth
  application.use(express.json({ limit: "1mb" }));
  application.use(express.urlencoded({ extended: true }));

  application.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "HemoLink Blood Donation API is running",
    });
  });

  application.use("/api/health", healthRouter);
  application.use("/api/v1/auth", authRouter);
  application.use("/api/profiles", profileRouter);
  application.use("/api/donors", donorRouter);
  application.use("/api/requests", donationRequestRouter);
  application.use("/api/notifications", notificationRouter);
  application.use("/api/donations", donationRecordRouter);
  application.use("/api/dashboard", dashboardRouter);
  application.use("/api/admin", adminRouter);
  application.use("/api/payments", paymentRouter);
  application.use("/api/ai", aiRouter);
  application.use("/api/contact", contactRouter);

  // Verification routes are enabled only outside production
  if (!isProduction) {
    application.use("/api/v1/authorization", authorizationRouter);
  }

  // Future feature routers will be mounted here under /api/v1/*

  application.use(notFoundHandler);
  application.use(errorHandler);

  return application;
}

export const app = createApp();
export default app;
