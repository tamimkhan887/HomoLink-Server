import { connectDB } from "../../config/database";
import type {
  BloodGroup,
  DonorAvailability,
} from "../../constants/blood-groups";
import { AppError } from "../../utils/appError";
import { DonorProfileModel } from "./donor.model";
import type { UpsertDonorInput } from "./donor.validation";

export interface DonorProfileDTO {
  userId: string;
  bloodGroup: BloodGroup;
  availability: DonorAvailability;
  lastDonationDate: string | null;
  createdAt: Date;
  updatedAt: Date;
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
