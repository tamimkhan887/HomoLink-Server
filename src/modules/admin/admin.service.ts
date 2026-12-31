import { ObjectId } from "mongodb";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import {
  USER_ROLES,
  USER_STATUSES,
  type UserRole,
  type UserStatus,
} from "../authorization/authorization.constants";
import {
  DonationRecordModel,
  VERIFICATION_STATUSES,
} from "../donation-history/donation-record.model";
import { verifyDonationRecordAsAdmin } from "../donation-history/donation-record.service";
import {
  BloodDonationRequestModel,
  REQUEST_STATUSES,
} from "../donations/donation-request.model";
import { DonorProfileModel } from "../donor/donor.model";
import { PaymentTransactionModel } from "../payment/payment.model";
import {
  PAYMENT_STATUSES,
  VERIFICATION_STATUSES as PAYMENT_VERIFICATION_STATUSES,
} from "../payment/payment.types";
import { AdminAuditLogModel, type AdminAction } from "./admin-audit-log.model";
import { escapeAdminRegex } from "./admin.validation";

async function writeAuditLog(entry: {
  adminId: string;
  action: AdminAction;
  targetType: "user" | "donation_record" | "donation_request";
  targetId: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}) {
  await AdminAuditLogModel.create({
    adminId: entry.adminId,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    reason: entry.reason ?? "",
    metadata: entry.metadata ?? {},
  });
}

function buildUserFilter(userId: string) {
  if (ObjectId.isValid(userId)) {
    return { $or: [{ _id: new ObjectId(userId) }, { id: userId }] };
  }
  return { id: userId };
}

export async function getAdminDashboardStats() {
  const conn = await connectDB();
  const db = conn.connection.db;
  if (!db) throw new AppError("Database unavailable", 503);

  const usersCol = db.collection("user");

  const [
    totalUsers,
    totalDonors,
    availableDonors,
    pendingRequests,
    inProgressRequests,
    completedRequests,
    canceledRequests,
    verifiedDonations,
    pendingDonations,
    bloodGroupDemand,
    requestsByStatus,
    fundingAgg,
  ] = await Promise.all([
    usersCol.countDocuments(),
    DonorProfileModel.countDocuments(),
    DonorProfileModel.countDocuments({ availability: "available" }),
    BloodDonationRequestModel.countDocuments({
      status: REQUEST_STATUSES.PENDING,
    }),
    BloodDonationRequestModel.countDocuments({
      status: REQUEST_STATUSES.IN_PROGRESS,
    }),
    BloodDonationRequestModel.countDocuments({ status: REQUEST_STATUSES.DONE }),
    BloodDonationRequestModel.countDocuments({
      status: REQUEST_STATUSES.CANCELED,
    }),
    DonationRecordModel.countDocuments({
      verificationStatus: VERIFICATION_STATUSES.VERIFIED,
    }),
    DonationRecordModel.countDocuments({
      verificationStatus: VERIFICATION_STATUSES.PENDING,
    }),
    BloodDonationRequestModel.aggregate<{ bloodGroup: string; count: number }>([
      { $group: { _id: "$bloodGroup", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $project: { _id: 0, bloodGroup: "$_id", count: 1 } },
    ]),
    BloodDonationRequestModel.aggregate<{ status: string; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $project: { _id: 0, status: "$_id", count: 1 } },
    ]),
    PaymentTransactionModel.aggregate<{ totalAmount: number }>([
      {
        $match: {
          status: PAYMENT_STATUSES.SUCCESS,
          verificationStatus: PAYMENT_VERIFICATION_STATUSES.VERIFIED,
        },
      },
      { $group: { _id: null, totalAmount: { $sum: "$amount" } } },
    ]),
  ]);

  return {
    totalUsers,
    totalDonors,
    availableDonors,
    pendingRequests,
    inProgressRequests,
    completedRequests,
    canceledRequests,
    verifiedDonations,
    pendingDonations,
    totalFunding: fundingAgg[0]?.totalAmount ?? 0,
    bloodGroupDemand,
    requestsByStatus,
  };
}

export async function listAdminUsers(query: {
  search?: string;
  role?: UserRole;
  status?: UserStatus;
  page: number;
  limit: number;
}) {
  const conn = await connectDB();
  const db = conn.connection.db;
  if (!db) throw new AppError("Database unavailable", 503);

  const filter: Record<string, unknown> = {};
  if (query.role) filter.role = query.role;
  if (query.status) filter.status = query.status;
  if (query.search) {
    const rx = new RegExp(escapeAdminRegex(query.search), "i");
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const usersCol = db.collection("user");
  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    usersCol
      .find(filter, {
        projection: {
          _id: 1,
          id: 1,
          name: 1,
          email: 1,
          image: 1,
          role: 1,
          status: 1,
          createdAt: 1,
        },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    usersCol.countDocuments(filter),
  ]);

  return {
    data: docs.map((u) => ({
      id: typeof u.id === "string" && u.id.length > 0 ? u.id : String(u._id),
      name: typeof u.name === "string" ? u.name : "",
      email: typeof u.email === "string" ? u.email : "",
      image: typeof u.image === "string" ? u.image : null,
      role: typeof u.role === "string" ? u.role : USER_ROLES.DONOR,
      status: typeof u.status === "string" ? u.status : USER_STATUSES.ACTIVE,
      createdAt: u.createdAt instanceof Date ? u.createdAt.toISOString() : null,
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / query.limit) : 0,
    },
  };
}

export async function updateAdminUserStatus(
  adminId: string,
  targetUserId: string,
  nextStatus: UserStatus,
  reason: string
) {
  if (adminId === targetUserId && nextStatus === USER_STATUSES.BLOCKED) {
    throw new AppError("Administrators cannot block their own account.", 400);
  }

  const conn = await connectDB();
  const db = conn.connection.db;
  if (!db) throw new AppError("Database unavailable", 503);

  const usersCol = db.collection("user");
  const filter = buildUserFilter(targetUserId);
  const target = await usersCol.findOne(filter, {
    projection: { _id: 1, id: 1, role: 1, status: 1 },
  });

  if (!target) {
    throw new AppError("User not found.", 404);
  }

  if (
    target.role === USER_ROLES.ADMIN &&
    nextStatus === USER_STATUSES.BLOCKED
  ) {
    const activeAdminCount = await usersCol.countDocuments({
      role: USER_ROLES.ADMIN,
      status: USER_STATUSES.ACTIVE,
    });
    if (activeAdminCount <= 1) {
      throw new AppError("Cannot block the last active administrator.", 409);
    }
  }

  await usersCol.updateOne(filter, { $set: { status: nextStatus } });

  await writeAuditLog({
    adminId,
    action:
      nextStatus === USER_STATUSES.BLOCKED ? "USER_BLOCKED" : "USER_UNBLOCKED",
    targetType: "user",
    targetId: targetUserId,
    reason,
    metadata: { previousStatus: target.status, nextStatus },
  });

  return { id: targetUserId, status: nextStatus };
}

export async function updateAdminUserRole(
  adminId: string,
  targetUserId: string,
  nextRole: UserRole,
  reason: string
) {
  if (adminId === targetUserId && nextRole !== USER_ROLES.ADMIN) {
    throw new AppError("Administrators cannot demote themselves.", 400);
  }

  const conn = await connectDB();
  const db = conn.connection.db;
  if (!db) throw new AppError("Database unavailable", 503);

  const usersCol = db.collection("user");
  const filter = buildUserFilter(targetUserId);
  const target = await usersCol.findOne(filter, {
    projection: { _id: 1, id: 1, role: 1, status: 1 },
  });

  if (!target) {
    throw new AppError("User not found.", 404);
  }

  if (target.role === USER_ROLES.ADMIN && nextRole !== USER_ROLES.ADMIN) {
    const activeAdminCount = await usersCol.countDocuments({
      role: USER_ROLES.ADMIN,
      status: USER_STATUSES.ACTIVE,
    });
    if (activeAdminCount <= 1) {
      throw new AppError("Cannot demote the last active administrator.", 409);
    }
  }

  await usersCol.updateOne(filter, { $set: { role: nextRole } });

  await writeAuditLog({
    adminId,
    action: "USER_ROLE_CHANGED",
    targetType: "user",
    targetId: targetUserId,
    reason,
    metadata: { previousRole: target.role, nextRole },
  });

  return { id: targetUserId, role: nextRole };
}

export async function listAdminRequests(query: {
  status?: string;
  bloodGroup?: string;
  page: number;
  limit: number;
}) {
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.bloodGroup) filter.bloodGroup = query.bloodGroup;

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    BloodDonationRequestModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    BloodDonationRequestModel.countDocuments(filter),
  ]);

  return {
    data: items.map((doc) => ({
      id: String(doc._id),
      recipientName: doc.recipientName,
      bloodGroup: doc.bloodGroup,
      hospitalName: doc.hospitalName,
      district: doc.district,
      upazila: doc.upazila,
      donationDate: doc.donationDate.toISOString(),
      donationTime: doc.donationTime,
      status: doc.status,
      requesterName: doc.requesterName,
      donorName: doc.donorName ?? null,
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / query.limit) : 0,
    },
  };
}

export async function listAdminDonations(query: {
  verificationStatus?: string;
  page: number;
  limit: number;
}) {
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (query.verificationStatus) {
    filter.verificationStatus = query.verificationStatus;
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    DonationRecordModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    DonationRecordModel.countDocuments(filter),
  ]);

  return {
    data: items.map((doc) => ({
      id: String(doc._id),
      donorId: doc.donorId,
      hospitalName: doc.hospitalName,
      district: doc.district,
      donationDate: doc.donationDate.toISOString(),
      unitsDonated: doc.unitsDonated,
      verificationStatus: doc.verificationStatus,
      verifiedBy: doc.verifiedBy ?? null,
      verifiedAt: doc.verifiedAt ? doc.verifiedAt.toISOString() : null,
      createdAt: doc.createdAt.toISOString(),
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / query.limit) : 0,
    },
  };
}

export async function verifyAdminDonation(
  adminId: string,
  donationId: string,
  verificationStatus: "verified" | "rejected",
  reason: string
) {
  const updated = await verifyDonationRecordAsAdmin(
    donationId,
    adminId,
    verificationStatus
  );

  await writeAuditLog({
    adminId,
    action:
      verificationStatus === "verified"
        ? "DONATION_VERIFIED"
        : "DONATION_REJECTED",
    targetType: "donation_record",
    targetId: donationId,
    reason,
    metadata: { verificationStatus },
  });

  return updated;
}

export async function listAuditLogs(query: { page: number; limit: number }) {
  await connectDB();
  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    AdminAuditLogModel.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    AdminAuditLogModel.countDocuments(),
  ]);

  return {
    data: items.map((log) => ({
      id: String(log._id),
      adminId: log.adminId,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      reason: log.reason ?? "",
      createdAt: log.createdAt.toISOString(),
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / query.limit) : 0,
    },
  };
}
