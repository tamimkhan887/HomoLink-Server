import { connectDB } from "../../config/database";
import { ApplicationProfileModel } from "./profile.model";
import type { UpdateProfileInput } from "./profile.validation";

export interface ProfileDTO {
  userId: string;
  phone: string;
  city: string;
  district: string;
  address: string;
  imageUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toProfileDTO(doc: {
  userId: string;
  phone?: string | null;
  city?: string | null;
  district?: string | null;
  address?: string | null;
  imageUrl?: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ProfileDTO {
  return {
    userId: doc.userId,
    phone: doc.phone ?? "",
    city: doc.city ?? "",
    district: doc.district ?? "",
    address: doc.address ?? "",
    imageUrl: doc.imageUrl ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getMyProfile(userId: string): Promise<ProfileDTO | null> {
  await connectDB();
  const doc = await ApplicationProfileModel.findOne({ userId }).lean();
  return doc ? toProfileDTO(doc) : null;
}

export async function updateMyProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<ProfileDTO> {
  await connectDB();

  // Explicit allow-list to prevent mass assignment
  const setFields: Partial<{
    phone: string;
    city: string;
    district: string;
    address: string;
  }> = {};

  if (input.phone !== undefined) setFields.phone = input.phone;
  if (input.city !== undefined) setFields.city = input.city;
  if (input.district !== undefined) setFields.district = input.district;
  if (input.address !== undefined) setFields.address = input.address;

  const doc = await ApplicationProfileModel.findOneAndUpdate(
    { userId },
    {
      $set: setFields,
      $setOnInsert: { userId },
    },
    {
      upsert: true,
      new: true,
      runValidators: true,
    }
  ).lean();

  return toProfileDTO(doc);
}

export async function updateMyProfileImage(
  userId: string,
  imageUrl: string
): Promise<ProfileDTO> {
  await connectDB();

  const doc = await ApplicationProfileModel.findOneAndUpdate(
    { userId },
    {
      $set: { imageUrl },
      $setOnInsert: { userId },
    },
    {
      upsert: true,
      new: true,
      runValidators: true,
    }
  ).lean();

  return toProfileDTO(doc);
}
