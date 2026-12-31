import { ObjectId } from "mongodb";
import { connectDB } from "../../config/database";
import { DonorProfileModel } from "../donor/donor.model";
import { ApplicationProfileModel } from "./profile.model";
import type { UpdateProfileInput } from "./profile.validation";

export interface ProfileDTO {
  userId: string;
  name: string;
  phone: string;
  city: string;
  district: string;
  upazila: string;
  bloodGroup: string;
  address: string;
  imageUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function buildUserFilter(userId: string) {
  if (ObjectId.isValid(userId)) {
    return { $or: [{ _id: new ObjectId(userId) }, { id: userId }] };
  }
  return { id: userId };
}

function toProfileDTO(
  doc: {
    userId: string;
    phone?: string | null;
    city?: string | null;
    district?: string | null;
    upazila?: string | null;
    bloodGroup?: string | null;
    address?: string | null;
    imageUrl?: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  fallbackName = "",
  fallbackBloodGroup = "",
  fallbackImage: string | null = null
): ProfileDTO {
  return {
    userId: doc.userId,
    name: fallbackName,
    phone: doc.phone ?? "",
    city: doc.city ?? "",
    district: doc.district ?? "",
    upazila: doc.upazila ?? "",
    bloodGroup: doc.bloodGroup || fallbackBloodGroup,
    address: doc.address ?? "",
    imageUrl: doc.imageUrl ?? fallbackImage,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getMyProfile(userId: string): Promise<ProfileDTO | null> {
  const conn = await connectDB();
  const db = conn.connection.db;

  const [doc, donorDoc, authUser] = await Promise.all([
    ApplicationProfileModel.findOne({ userId }).lean(),
    DonorProfileModel.findOne({ userId }).select("bloodGroup").lean(),
    db
      ? db.collection("user").findOne(buildUserFilter(userId), {
          projection: { name: 1, image: 1 },
        })
      : null,
  ]);

  const authName = typeof authUser?.name === "string" ? authUser.name : "";
  const authImage = typeof authUser?.image === "string" ? authUser.image : null;
  const donorBloodGroup = donorDoc?.bloodGroup ?? "";

  if (!doc) {
    const now = new Date();
    return {
      userId,
      name: authName,
      phone: "",
      city: "",
      district: "",
      upazila: "",
      bloodGroup: donorBloodGroup,
      address: "",
      imageUrl: authImage,
      createdAt: now,
      updatedAt: now,
    };
  }

  return toProfileDTO(doc, authName, donorBloodGroup, authImage);
}

export async function updateMyProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<ProfileDTO> {
  const conn = await connectDB();
  const db = conn.connection.db;

  // Explicit allow-list to prevent mass assignment
  const setFields: Partial<{
    phone: string;
    city: string;
    district: string;
    upazila: string;
    bloodGroup: string;
    address: string;
  }> = {};

  if (input.phone !== undefined) setFields.phone = input.phone;
  if (input.city !== undefined) setFields.city = input.city;
  if (input.district !== undefined) setFields.district = input.district;
  if (input.upazila !== undefined) setFields.upazila = input.upazila;
  if (input.bloodGroup !== undefined) setFields.bloodGroup = input.bloodGroup;
  if (input.address !== undefined) setFields.address = input.address;

  const tasks: Promise<unknown>[] = [];

  // Sync name directly on Better Auth user record so navbar/sidebar stay up to date
  if (input.name !== undefined && db) {
    tasks.push(
      db.collection("user").updateOne(buildUserFilter(userId), {
        $set: { name: input.name },
      })
    );
  }

  // Keep DonorProfile bloodGroup in sync when the user has a donor record
  if (input.bloodGroup) {
    tasks.push(
      DonorProfileModel.updateOne(
        { userId },
        { $set: { bloodGroup: input.bloodGroup } }
      )
    );
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }

  const doc = await ApplicationProfileModel.findOneAndUpdate(
    { userId },
    Object.keys(setFields).length > 0
      ? { $set: setFields, $setOnInsert: { userId } }
      : { $setOnInsert: { userId } },
    {
      upsert: true,
      new: true,
      runValidators: true,
    }
  ).lean();

  const authUser = db
    ? await db.collection("user").findOne(buildUserFilter(userId), {
        projection: { name: 1, image: 1 },
      })
    : null;

  return toProfileDTO(
    doc,
    typeof authUser?.name === "string" ? authUser.name : "",
    input.bloodGroup ?? "",
    typeof authUser?.image === "string" ? authUser.image : null
  );
}

export async function updateMyProfileImage(
  userId: string,
  imageUrl: string
): Promise<ProfileDTO> {
  const conn = await connectDB();
  const db = conn.connection.db;

  const [doc] = await Promise.all([
    ApplicationProfileModel.findOneAndUpdate(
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
    ).lean(),
    db
      ? db.collection("user").updateOne(buildUserFilter(userId), {
          $set: { image: imageUrl },
        })
      : Promise.resolve(),
  ]);

  const authUser = db
    ? await db.collection("user").findOne(buildUserFilter(userId), {
        projection: { name: 1 },
      })
    : null;

  return toProfileDTO(
    doc,
    typeof authUser?.name === "string" ? authUser.name : "",
    "",
    imageUrl
  );
}
