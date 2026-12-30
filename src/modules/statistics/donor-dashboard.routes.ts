import { Router } from "express";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import { requireAuth } from "../auth/auth.middleware";
import {
  requireActiveUser,
  requireDonor,
} from "../authorization/authorization.middleware";
import {
  DonationRecordModel,
  VERIFICATION_STATUSES,
} from "../donation-history/donation-record.model";
import { BloodDonationRequestModel } from "../donations/donation-request.model";
import { DonorResponseModel } from "../donations/donor-response.model";
import { DonorProfileModel } from "../donor/donor.model";
import { NotificationModel } from "../notifications/notification.model";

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

export { dashboardRouter };
