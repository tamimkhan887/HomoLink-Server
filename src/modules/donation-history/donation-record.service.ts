import { Types } from "mongoose";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import {
  USER_ROLES,
  type UserRole,
} from "../authorization/authorization.constants";
import {
  DonationRecordModel,
  VERIFICATION_STATUSES,
  type VerificationStatus,
} from "./donation-record.model";
import type {
  CreateDonationRecordInput,
  ListDonationHistoryQuery,
  UpdateDonationRecordInput,
} from "./donation-record.validation";

export interface DonationRecordDTO {
  id: string;
  donorId: string;
  requestId: string | null;
  hospitalName: string;
  district: string;
  donationDate: string;
  unitsDonated: number;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  createdAt: string;
}

function toDTO(doc: {
  _id: unknown;
  donorId: string;
  requestId?: string | null;
  hospitalName: string;
  district: string;
  donationDate: Date;
  unitsDonated: number;
  verificationStatus: VerificationStatus;
  verifiedAt?: Date | null;
  createdAt: Date;
}): DonationRecordDTO {
  return {
    id: String(doc._id),
    donorId: doc.donorId,
    requestId: doc.requestId ?? null,
    hospitalName: doc.hospitalName,
    district: doc.district,
    donationDate: doc.donationDate.toISOString(),
    unitsDonated: doc.unitsDonated,
    verificationStatus: doc.verificationStatus,
    verifiedAt: doc.verifiedAt ? doc.verifiedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function createDonationRecord(
  donorId: string,
  input: CreateDonationRecordInput
): Promise<DonationRecordDTO> {
  await connectDB();

  try {
    const created = await DonationRecordModel.create({
      donorId,
      ...(input.requestId ? { requestId: input.requestId } : {}),
      hospitalName: input.hospitalName,
      district: input.district,
      donationDate: new Date(input.donationDate),
      unitsDonated: input.unitsDonated,
      // Donors can never self-verify
      verificationStatus: VERIFICATION_STATUSES.PENDING,
      verifiedBy: null,
      verifiedAt: null,
    });
    return toDTO(created);
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    ) {
      throw new AppError(
        "A donation record already exists for this request.",
        409
      );
    }
    throw error;
  }
}

export async function listMyDonationRecords(
  donorId: string,
  query: ListDonationHistoryQuery
) {
  await connectDB();
  const filter: Record<string, unknown> = { donorId };
  if (query.verificationStatus) {
    filter.verificationStatus = query.verificationStatus;
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    DonationRecordModel.find(filter)
      .sort({ donationDate: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    DonationRecordModel.countDocuments(filter),
  ]);

  return {
    data: items.map(toDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / query.limit) : 0,
    },
  };
}

export async function getDonationRecordById(
  id: string,
  actor: { id: string; role: UserRole }
): Promise<DonationRecordDTO> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid donation record identifier.", 400);
  }
  await connectDB();

  const doc = await DonationRecordModel.findById(new Types.ObjectId(id)).lean();
  if (!doc) {
    throw new AppError("Donation record not found.", 404);
  }

  if (doc.donorId !== actor.id && actor.role !== USER_ROLES.ADMIN) {
    throw new AppError(
      "You do not have permission to view this donation record.",
      403
    );
  }

  return toDTO(doc);
}

export async function updateDonationRecord(
  id: string,
  actor: { id: string; role: UserRole },
  input: UpdateDonationRecordInput
): Promise<DonationRecordDTO> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid donation record identifier.", 400);
  }
  await connectDB();

  const existing = await DonationRecordModel.findById(
    new Types.ObjectId(id)
  ).lean();
  if (!existing) {
    throw new AppError("Donation record not found.", 404);
  }

  if (existing.donorId !== actor.id && actor.role !== USER_ROLES.ADMIN) {
    throw new AppError(
      "You do not have permission to update this donation record.",
      403
    );
  }

  if (
    existing.verificationStatus === VERIFICATION_STATUSES.VERIFIED &&
    actor.role !== USER_ROLES.ADMIN
  ) {
    throw new AppError("Verified donation records cannot be edited.", 400);
  }

  const setFields: Record<string, unknown> = {};
  if (input.hospitalName !== undefined) setFields.hospitalName = input.hospitalName;
  if (input.district !== undefined) setFields.district = input.district;
  if (input.donationDate !== undefined) setFields.donationDate = new Date(input.donationDate);
  if (input.unitsDonated !== undefined) setFields.unitsDonated = input.unitsDonated;

  const updated = await DonationRecordModel.findByIdAndUpdate(
    new Types.ObjectId(id),
    { $set: setFields },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError("Donation record not found.", 404);
  }

  return toDTO(updated);
}

export async function verifyDonationRecordAsAdmin(
  id: string,
  adminId: string,
  verificationStatus: "verified" | "rejected"
): Promise<DonationRecordDTO> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid donation record identifier.", 400);
  }
  await connectDB();

  const existing = await DonationRecordModel.findById(
    new Types.ObjectId(id)
  ).lean();
  if (!existing) {
    throw new AppError("Donation record not found.", 404);
  }

  if (existing.donorId === adminId) {
    throw new AppError(
      "Administrators cannot verify their own donation records.",
      403
    );
  }

  const updated = await DonationRecordModel.findByIdAndUpdate(
    new Types.ObjectId(id),
    {
      $set: {
        verificationStatus,
        verifiedBy: adminId,
        verifiedAt: new Date(),
      },
    },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError("Donation record not found.", 404);
  }

  return toDTO(updated);
}

export async function getMyDonationStats(donorId: string) {
  await connectDB();

  const [verifiedAgg, pendingCount] = await Promise.all([
    DonationRecordModel.aggregate<{
      totalVerifiedDonations: number;
      totalUnitsDonated: number;
    }>([
      {
        $match: {
          donorId,
          verificationStatus: VERIFICATION_STATUSES.VERIFIED,
        },
      },
      {
        $group: {
          _id: null,
          totalVerifiedDonations: { $sum: 1 },
          totalUnitsDonated: { $sum: "$unitsDonated" },
        },
      },
    ]),
    DonationRecordModel.countDocuments({
      donorId,
      verificationStatus: VERIFICATION_STATUSES.PENDING,
    }),
  ]);

  return {
    totalVerifiedDonations: verifiedAgg[0]?.totalVerifiedDonations ?? 0,
    totalUnitsDonated: verifiedAgg[0]?.totalUnitsDonated ?? 0,
    totalPendingRecords: pendingCount,
  };
}
