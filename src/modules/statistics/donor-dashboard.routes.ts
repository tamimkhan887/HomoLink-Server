import { Router } from "express";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import { requireAuth } from "../auth/auth.middleware";
import {
  requireActiveUser,
  requireDonor,
  requireRoles,
} from "../authorization/authorization.middleware";
import { USER_ROLES } from "../authorization/authorization.constants";
import {
  DonationRecordModel,
  VERIFICATION_STATUSES,
} from "../donation-history/donation-record.model";
import { BloodDonationRequestModel } from "../donations/donation-request.model";
import { DonorResponseModel } from "../donations/donor-response.model";
import { DonorProfileModel } from "../donor/donor.model";
import { NotificationModel } from "../notifications/notification.model";
import { PaymentTransactionModel } from "../payment/payment.model";
import {
  PAYMENT_STATUSES,
  VERIFICATION_STATUSES as PAYMENT_VERIFICATION_STATUSES,
} from "../payment/payment.types";

const dashboardRouter = Router();

/**
 * Aggregated real-data donor dashboard endpoint.
 * Strictly counts ONLY verified donation records as completed donations.
 */
dashboardRouter.get(
  "/donor",
  requireAuth,
  requireActiveUser,
  requireDonor,
  catchAsync(async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    await connectDB();

    const [
      donorProfile,
      totalVerifiedDonations,
      totalRequestResponses,
      totalAcceptedResponses,
      recentDonationRecords,
      recentRequests,
      recentActivities,
      monthlySummary,
    ] = await Promise.all([
      DonorProfileModel.findOne({ userId }).lean(),
      DonationRecordModel.countDocuments({
        donorId: userId,
        verificationStatus: VERIFICATION_STATUSES.VERIFIED,
      }),
      DonorResponseModel.countDocuments({ donorId: userId }),
      DonorResponseModel.countDocuments({
        donorId: userId,
        status: "accepted",
      }),
      DonationRecordModel.find({ donorId: userId })
        .sort({ donationDate: -1 })
        .limit(5)
        .lean(),
      BloodDonationRequestModel.find({ requesterId: userId })
        .sort({ createdAt: -1 })
        .limit(3)
        .lean(),
      NotificationModel.find({ recipientId: userId })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      DonationRecordModel.aggregate<{ month: string; count: number }>([
        {
          $match: {
            donorId: userId,
            verificationStatus: VERIFICATION_STATUSES.VERIFIED,
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m", date: "$donationDate" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, month: "$_id", count: 1 } },
      ]),
    ]);

    res.status(200).json({
      success: true,
      message: "Donor dashboard retrieved successfully",
      data: {
        donorProfile: donorProfile
          ? {
              bloodGroup: donorProfile.bloodGroup,
              availability: donorProfile.availability,
              lastDonationDate: donorProfile.lastDonationDate
                ? donorProfile.lastDonationDate.toISOString()
                : null,
            }
          : null,
        totalVerifiedDonations,
        totalRequestResponses,
        totalAcceptedResponses,
        recentDonationRecords: recentDonationRecords.map((doc) => ({
          id: String(doc._id),
          hospitalName: doc.hospitalName,
          district: doc.district,
          donationDate: doc.donationDate.toISOString(),
          unitsDonated: doc.unitsDonated,
          verificationStatus: doc.verificationStatus,
        })),
        recentRequests: recentRequests.map((reqDoc) => ({
          id: String(reqDoc._id),
          recipientName: reqDoc.recipientName,
          bloodGroup: reqDoc.bloodGroup,
          district: reqDoc.district,
          upazila: reqDoc.upazila,
          donationDate: reqDoc.donationDate.toISOString(),
          donationTime: reqDoc.donationTime,
          status: reqDoc.status,
        })),
        recentActivities: recentActivities.map((n) => ({
          id: String(n._id),
          type: n.type,
          title: n.title,
          message: n.message,
          actionUrl: n.actionUrl ?? null,
          createdAt: n.createdAt.toISOString(),
        })),
        monthlyDonationSummary: monthlySummary,
      },
    });
  })
);

/**
 * Aggregated real-data volunteer dashboard endpoint.
 * Accessible to volunteers and admins.
 */
dashboardRouter.get(
  "/volunteer",
  requireAuth,
  requireActiveUser,
  requireRoles(USER_ROLES.VOLUNTEER, USER_ROLES.ADMIN),
  catchAsync(async (_req, res) => {
    const conn = await connectDB();
    const db = conn.connection.db;
    if (!db) throw new AppError("Database unavailable", 503);

    const [
      totalUsers,
      totalDonors,
      totalRequests,
      fundingAgg,
      statusAgg,
      bloodGroupAgg,
      recentRequests,
    ] = await Promise.all([
      db.collection("user").countDocuments(),
      DonorProfileModel.countDocuments(),
      BloodDonationRequestModel.countDocuments(),
      PaymentTransactionModel.aggregate<{ totalAmount: number }>([
        {
          $match: {
            status: PAYMENT_STATUSES.SUCCESS,
            verificationStatus: PAYMENT_VERIFICATION_STATUSES.VERIFIED,
          },
        },
        { $group: { _id: null, totalAmount: { $sum: "$amount" } } },
      ]),
      BloodDonationRequestModel.aggregate<{ _id: string; count: number }>([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      BloodDonationRequestModel.aggregate<{
        bloodGroup: string;
        count: number;
      }>([
        { $group: { _id: "$bloodGroup", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $project: { _id: 0, bloodGroup: "$_id", count: 1 } },
      ]),
      BloodDonationRequestModel.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .select(
          "recipientName bloodGroup hospitalName district upazila donationDate donationTime status"
        )
        .lean(),
    ]);

    const statusMap = new Map(statusAgg.map((s) => [s._id, s.count]));
    const statusBreakdown = [
      { status: "pending", label: "Pending", count: statusMap.get("pending") ?? 0 },
      {
        status: "inprogress",
        label: "In progress",
        count: statusMap.get("inprogress") ?? 0,
      },
      { status: "done", label: "Done", count: statusMap.get("done") ?? 0 },
      { status: "canceled", label: "Canceled", count: statusMap.get("canceled") ?? 0 },
    ].map((item) => ({
      ...item,
      percentage:
        totalRequests > 0 ? Math.round((item.count / totalRequests) * 100) : 0,
    }));

    res.status(200).json({
      success: true,
      message: "Volunteer dashboard retrieved successfully",
      data: {
        totalUsers,
        totalDonors,
        totalFunding: fundingAgg[0]?.totalAmount ?? 0,
        totalRequests,
        statusBreakdown,
        bloodGroupDemand: bloodGroupAgg,
        recentRequests: recentRequests.map((reqDoc) => ({
          id: String(reqDoc._id),
          recipientName: reqDoc.recipientName,
          bloodGroup: reqDoc.bloodGroup,
          hospitalName: reqDoc.hospitalName,
          district: reqDoc.district,
          upazila: reqDoc.upazila,
          donationDate: reqDoc.donationDate.toISOString(),
          donationTime: reqDoc.donationTime,
          status: reqDoc.status,
        })),
      },
    });
  })
);

export { dashboardRouter };
