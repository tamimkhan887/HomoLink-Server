import type { PipelineStage } from "mongoose";
import { connectDB } from "../../config/database";
import {
  DONOR_AVAILABILITY,
  type BloodGroup,
  type DonorAvailability,
} from "../../constants/blood-groups";
import { USER_STATUSES } from "../authorization/authorization.constants";
import { AppError } from "../../utils/appError";
import { DonorProfileModel } from "./donor.model";
import {
  escapeRegex,
  type PublicDonorQuery,
  type UpsertDonorInput,
} from "./donor.validation";

export interface DonorProfileDTO {
  userId: string;
  bloodGroup: BloodGroup;
  availability: DonorAvailability;
  lastDonationDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicDonorDTO {
  id: string;
  name: string;
  bloodGroup: BloodGroup;
  district: string;
  upazila: string;
  city: string;
  available: boolean;
  avatar: string | null;
  email?: string;
  phone?: string;
}

export interface PublicDonorListResult {
  data: PublicDonorDTO[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function toDonorDTO(doc: {
  userId: string;
  bloodGroup: string;
  availability: string;
  lastDonationDate?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): DonorProfileDTO {
  return {
    userId: doc.userId,
    bloodGroup: doc.bloodGroup as BloodGroup,
    availability: doc.availability as DonorAvailability,
    lastDonationDate: doc.lastDonationDate
      ? doc.lastDonationDate.toISOString()
      : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function buildPublicDonorPipeline(
  matchDonor: Record<string, unknown>,
  query?: Pick<PublicDonorQuery, "search" | "district">,
  includeContact = false
): PipelineStage[] {
  const stages: PipelineStage[] = [
    { $match: matchDonor },
    {
      $lookup: {
        from: "user_profiles",
        localField: "userId",
        foreignField: "userId",
        as: "profile",
      },
    },
    {
      $unwind: {
        path: "$profile",
        preserveNullAndEmptyArrays: true,
      },
    },
  ];

  // Filter district EARLY before the correlated `user` lookup for better performance
  if (query?.district) {
    const districtRegex = new RegExp(`^${escapeRegex(query.district)}$`, "i");
    stages.push({
      $match: {
        "profile.district": districtRegex,
      },
    });
  }

  stages.push(
    {
      $lookup: {
        from: "user",
        let: { uid: "$userId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $eq: [{ $toString: "$_id" }, "$$uid"] },
                  { $eq: ["$id", "$$uid"] },
                ],
              },
            },
          },
          {
            $project: {
              _id: 0,
              name: 1,
              image: 1,
              status: 1,
              ...(includeContact ? { email: 1 } : {}),
            },
          },
        ],
        as: "account",
      },
    },
    {
      $unwind: {
        path: "$account",
        preserveNullAndEmptyArrays: false,
      },
    },
    {
      $match: {
        "account.status": USER_STATUSES.ACTIVE,
      },
    }
  );

  if (query?.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), "i");
    stages.push({
      $match: {
        $or: [
          { "account.name": searchRegex },
          { "profile.district": searchRegex },
          { "profile.upazila": searchRegex },
          { "profile.city": searchRegex },
        ],
      },
    });
  }

  // Strict privacy projection: never expose email, phone, address, or auth secrets
  stages.push({
    $project: {
      _id: 0,
      id: "$userId",
      name: "$account.name",
      bloodGroup: 1,
      district: { $ifNull: ["$profile.district", ""] },
      upazila: { $ifNull: ["$profile.upazila", ""] },
      city: { $ifNull: ["$profile.city", ""] },
      available: { $eq: ["$availability", DONOR_AVAILABILITY.AVAILABLE] },
      avatar: {
        $ifNull: ["$profile.imageUrl", { $ifNull: ["$account.image", null] }],
      },
      ...(includeContact
        ? {
            email: { $ifNull: ["$account.email", ""] },
            phone: { $ifNull: ["$profile.phone", ""] },
          }
        : {}),
      updatedAt: 1,
    },
  });

  return stages;
}

export async function listPublicDonors(
  query: PublicDonorQuery
): Promise<PublicDonorListResult> {
  await connectDB();

  const matchDonor: Record<string, unknown> = {};
  if (query.bloodGroup) {
    matchDonor.bloodGroup = query.bloodGroup;
  }
  if (query.available !== undefined) {
    matchDonor.availability = query.available
      ? DONOR_AVAILABILITY.AVAILABLE
      : DONOR_AVAILABILITY.UNAVAILABLE;
  }

  const skip = (query.page - 1) * query.limit;
  const basePipeline = buildPublicDonorPipeline(matchDonor, {
    search: query.search,
    district: query.district,
  });

  const [result] = await DonorProfileModel.aggregate<{
    items: Array<PublicDonorDTO & { updatedAt?: Date }>;
    totalCount: Array<{ count: number }>;
  }>([
    ...basePipeline,
    {
      $sort: { updatedAt: -1, id: 1 },
    },
    {
      $facet: {
        items: [
          { $skip: skip },
          { $limit: query.limit },
          { $project: { updatedAt: 0 } },
        ],
        totalCount: [{ $count: "count" }],
      },
    },
  ]);

  const total = result?.totalCount[0]?.count ?? 0;
  const totalPages = total > 0 ? Math.ceil(total / query.limit) : 0;

  return {
    data: (result?.items ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      bloodGroup: item.bloodGroup,
      district: item.district,
      upazila: item.upazila ?? "",
      city: item.city,
      available: item.available,
      avatar: item.avatar ?? null,
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
    },
  };
}

export async function getPublicDonorById(
  donorId: string
): Promise<PublicDonorDTO | null> {
  await connectDB();

  const pipeline = buildPublicDonorPipeline(
    { userId: donorId },
    undefined,
    true
  );
  const [item] = await DonorProfileModel.aggregate<PublicDonorDTO>([
    ...pipeline,
    { $limit: 1 },
    { $project: { updatedAt: 0 } },
  ]);

  return item ?? null;
}

export async function getMyDonorProfile(
  userId: string
): Promise<DonorProfileDTO | null> {
  await connectDB();
  const doc = await DonorProfileModel.findOne({ userId }).lean();
  return doc ? toDonorDTO(doc) : null;
}

export async function upsertMyDonorProfile(
  userId: string,
  input: UpsertDonorInput
): Promise<DonorProfileDTO> {
  await connectDB();

  const updatePayload: {
    $set: Record<string, unknown>;
    $unset?: Record<string, 1>;
    $setOnInsert: { userId: string };
  } = {
    $set: {
      bloodGroup: input.bloodGroup,
      availability: input.availability,
    },
    $setOnInsert: { userId },
  };

  if (input.lastDonationDate === null) {
    updatePayload.$unset = { lastDonationDate: 1 };
  } else if (input.lastDonationDate !== undefined) {
    updatePayload.$set.lastDonationDate = new Date(input.lastDonationDate);
  }

  const doc = await DonorProfileModel.findOneAndUpdate(
    { userId },
    updatePayload,
    {
      upsert: true,
      new: true,
      runValidators: true,
    }
  ).lean();

  return toDonorDTO(doc);
}

export async function updateMyAvailability(
  userId: string,
  availability: DonorAvailability
): Promise<DonorProfileDTO> {
  await connectDB();

  const doc = await DonorProfileModel.findOneAndUpdate(
    { userId },
    { $set: { availability } },
    { new: true, runValidators: true }
  ).lean();

  if (!doc) {
    throw new AppError(
      "Please complete your donor profile before updating availability.",
      404
    );
  }

  return toDonorDTO(doc);
}
