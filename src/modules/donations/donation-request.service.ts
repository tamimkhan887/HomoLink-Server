import { Types } from "mongoose";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import {
  USER_ROLES,
  type UserRole,
} from "../authorization/authorization.constants";
import { NOTIFICATION_TYPES } from "../notifications/notification.model";
import { createNotification } from "../notifications/notification.service";
import {
  BloodDonationRequestModel,
  REQUEST_STATUSES,
  type RequestStatus,
} from "./donation-request.model";
import { DonorResponseModel } from "./donor-response.model";
import {
  escapeRequestRegex,
  isAllowedStatusTransition,
  type CreateRequestInput,
  type ListRequestsQuery,
  type UpdateRequestInput,
} from "./donation-request.validation";

export interface PublicRequestDTO {
  id: string;
  recipientName: string;
  bloodGroup: string;
  unitsRequired: number;
  hospitalName: string;
  district: string;
  upazila: string;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
  status: RequestStatus;
  createdAt: string;
}

export interface PrivateRequestDTO extends PublicRequestDTO {
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  fullAddress: string;
  donorId: string | null;
  donorName: string | null;
  donorEmail: string | null;
}

function toPublicDTO(doc: {
  _id: Types.ObjectId | unknown;
  recipientName: string;
  bloodGroup: string;
  unitsRequired: number;
  hospitalName: string;
  district: string;
  upazila: string;
  donationDate: Date;
  donationTime: string;
  requestMessage?: string | null;
  status: RequestStatus;
  createdAt: Date;
}): PublicRequestDTO {
  return {
    id: String(doc._id),
    recipientName: doc.recipientName,
    bloodGroup: doc.bloodGroup,
    unitsRequired: doc.unitsRequired,
    hospitalName: doc.hospitalName,
    district: doc.district,
    upazila: doc.upazila,
    donationDate: doc.donationDate.toISOString(),
    donationTime: doc.donationTime,
    requestMessage: doc.requestMessage ?? "",
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
  };
}

function toPrivateDTO(doc: {
  _id: Types.ObjectId | unknown;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  recipientName: string;
  bloodGroup: string;
  unitsRequired: number;
  hospitalName: string;
  district: string;
  upazila: string;
  fullAddress: string;
  donationDate: Date;
  donationTime: string;
  requestMessage?: string | null;
  status: RequestStatus;
  donorId?: string | null;
  donorName?: string | null;
  donorEmail?: string | null;
  createdAt: Date;
}): PrivateRequestDTO {
  return {
    ...toPublicDTO(doc),
    requesterId: doc.requesterId,
    requesterName: doc.requesterName,
    requesterEmail: doc.requesterEmail,
    fullAddress: doc.fullAddress,
    donorId: doc.donorId ?? null,
    donorName: doc.donorName ?? null,
    donorEmail: doc.donorEmail ?? null,
  };
}

function assertValidObjectId(id: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid donation request identifier.", 400);
  }
  return new Types.ObjectId(id);
}

export async function createDonationRequest(
  actor: { id: string; name: string; email: string },
  input: CreateRequestInput
): Promise<PrivateRequestDTO> {
  await connectDB();

  const created = await BloodDonationRequestModel.create({
    requesterId: actor.id,
    requesterName: actor.name,
    requesterEmail: actor.email,
    recipientName: input.recipientName,
    bloodGroup: input.bloodGroup,
    unitsRequired: input.unitsRequired,
    hospitalName: input.hospitalName,
    district: input.district,
    upazila: input.upazila,
    fullAddress: input.fullAddress,
    donationDate: new Date(input.donationDate),
    donationTime: input.donationTime,
    requestMessage: input.requestMessage,
    status: REQUEST_STATUSES.PENDING,
    statusHistory: [
      {
        status: REQUEST_STATUSES.PENDING,
        changedBy: actor.id,
        changedAt: new Date(),
      },
    ],
  });

  return toPrivateDTO(created);
}

export async function listPublicRequests(query: ListRequestsQuery) {
  await connectDB();

  // Public listing defaults to pending requests only
  const filter: Record<string, unknown> = {
    status: query.status ?? REQUEST_STATUSES.PENDING,
  };

  if (query.bloodGroup) filter.bloodGroup = query.bloodGroup;
  if (query.district) {
    filter.district = new RegExp(`^${escapeRequestRegex(query.district)}$`, "i");
  }
  if (query.search) {
    const rx = new RegExp(escapeRequestRegex(query.search), "i");
    filter.$or = [
      { recipientName: rx },
      { hospitalName: rx },
      { district: rx },
      { upazila: rx },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    BloodDonationRequestModel.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    BloodDonationRequestModel.countDocuments(filter),
  ]);

  return {
    data: items.map(toPublicDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / query.limit) : 0,
    },
  };
}

export async function listMyRequests(
  userId: string,
  query: ListRequestsQuery
) {
  await connectDB();

  const filter: Record<string, unknown> = { requesterId: userId };
  if (query.status) filter.status = query.status;

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    BloodDonationRequestModel.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    BloodDonationRequestModel.countDocuments(filter),
  ]);

  return {
    data: items.map(toPrivateDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / query.limit) : 0,
    },
  };
}

export async function listMyResponses(userId: string) {
  await connectDB();

  const responses = await DonorResponseModel.find({ donorId: userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate("requestId")
    .lean();

  return responses
    .filter((entry) => entry.requestId && typeof entry.requestId === "object")
    .map((entry) => {
      const reqDoc = entry.requestId as unknown as {
        _id: Types.ObjectId;
        recipientName: string;
        bloodGroup: string;
        unitsRequired: number;
        hospitalName: string;
        district: string;
        upazila: string;
        donationDate: Date;
        donationTime: string;
        requestMessage?: string | null;
        status: RequestStatus;
        createdAt: Date;
      };
      return {
        responseId: String(entry._id),
        responseStatus: entry.status,
        respondedAt: entry.createdAt.toISOString(),
        request: toPublicDTO(reqDoc),
      };
    });
}

export async function getRequestById(
  id: string,
  viewer?: { id: string; role: UserRole } | null
): Promise<PublicRequestDTO | PrivateRequestDTO> {
  await connectDB();
  const objectId = assertValidObjectId(id);
  const doc = await BloodDonationRequestModel.findById(objectId).lean();

  if (!doc) {
    throw new AppError("Donation request not found.", 404);
  }

  const canSeePrivate =
    Boolean(viewer) &&
    (viewer?.id === doc.requesterId ||
      viewer?.id === doc.donorId ||
      viewer?.role === USER_ROLES.ADMIN ||
      viewer?.role === USER_ROLES.VOLUNTEER);

  return canSeePrivate ? toPrivateDTO(doc) : toPublicDTO(doc);
}

export async function updateDonationRequest(
  id: string,
  actor: { id: string; role: UserRole },
  input: UpdateRequestInput
): Promise<PrivateRequestDTO> {
  await connectDB();
  const objectId = assertValidObjectId(id);

  const existing = await BloodDonationRequestModel.findById(objectId).lean();
  if (!existing) {
    throw new AppError("Donation request not found.", 404);
  }

  if (existing.requesterId !== actor.id && actor.role !== USER_ROLES.ADMIN) {
    throw new AppError("You do not have permission to edit this request.", 403);
  }

  if (existing.status !== REQUEST_STATUSES.PENDING) {
    throw new AppError("Only pending requests can be edited.", 400);
  }

  const setFields: Record<string, unknown> = {};
  if (input.recipientName !== undefined) setFields.recipientName = input.recipientName;
  if (input.bloodGroup !== undefined) setFields.bloodGroup = input.bloodGroup;
  if (input.unitsRequired !== undefined) setFields.unitsRequired = input.unitsRequired;
  if (input.hospitalName !== undefined) setFields.hospitalName = input.hospitalName;
  if (input.district !== undefined) setFields.district = input.district;
  if (input.upazila !== undefined) setFields.upazila = input.upazila;
  if (input.fullAddress !== undefined) setFields.fullAddress = input.fullAddress;
  if (input.donationDate !== undefined) setFields.donationDate = new Date(input.donationDate);
  if (input.donationTime !== undefined) setFields.donationTime = input.donationTime;
  if (input.requestMessage !== undefined) setFields.requestMessage = input.requestMessage;

  const updated = await BloodDonationRequestModel.findOneAndUpdate(
    { _id: objectId, status: REQUEST_STATUSES.PENDING },
    { $set: setFields },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError("Request could not be updated.", 409);
  }

  if (updated.donorId) {
    await createNotification({
      recipientId: updated.donorId,
      actorId: actor.id,
      type: NOTIFICATION_TYPES.REQUEST_UPDATED,
      title: "Donation request updated",
      message: "Details on a donation request you responded to were updated.",
      relatedRequestId: String(updated._id),
      actionUrl: `/donation-requests/${String(updated._id)}`,
    });
  }

  return toPrivateDTO(updated);
}

export async function transitionRequestStatus(
  id: string,
  actor: { id: string; role: UserRole },
  nextStatus: RequestStatus
): Promise<PrivateRequestDTO> {
  await connectDB();
  const objectId = assertValidObjectId(id);

  const existing = await BloodDonationRequestModel.findById(objectId).lean();
  if (!existing) {
    throw new AppError("Donation request not found.", 404);
  }

  const isOwner = existing.requesterId === actor.id;
  const isStaff =
    actor.role === USER_ROLES.ADMIN || actor.role === USER_ROLES.VOLUNTEER;

  if (!isOwner && !isStaff) {
    throw new AppError(
      "You do not have permission to change this request status.",
      403
    );
  }

  if (nextStatus === REQUEST_STATUSES.IN_PROGRESS) {
    throw new AppError(
      "Use the donor response endpoint to accept a pending request.",
      400
    );
  }

  if (!isAllowedStatusTransition(existing.status, nextStatus)) {
    throw new AppError(
      `Invalid status transition from '${existing.status}' to '${nextStatus}'.`,
      400
    );
  }

  // Atomic conditional update prevents race conditions
  const updated = await BloodDonationRequestModel.findOneAndUpdate(
    { _id: objectId, status: existing.status },
    {
      $set: { status: nextStatus },
      $push: {
        statusHistory: {
          status: nextStatus,
          changedBy: actor.id,
          changedAt: new Date(),
        },
      },
    },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError("Request status changed concurrently. Please retry.", 409);
  }

  if (
    updated.donorId &&
    (nextStatus === REQUEST_STATUSES.DONE ||
      nextStatus === REQUEST_STATUSES.CANCELED)
  ) {
    await createNotification({
      recipientId: updated.donorId,
      actorId: actor.id,
      type:
        nextStatus === REQUEST_STATUSES.DONE
          ? NOTIFICATION_TYPES.REQUEST_FULFILLED
          : NOTIFICATION_TYPES.REQUEST_CANCELLED,
      title:
        nextStatus === REQUEST_STATUSES.DONE
          ? "Donation marked as completed"
          : "Donation request canceled",
      message:
        nextStatus === REQUEST_STATUSES.DONE
          ? "A blood donation request you supported has been marked as completed."
          : "A blood donation request you responded to has been canceled.",
      relatedRequestId: String(updated._id),
      actionUrl: `/donation-requests/${String(updated._id)}`,
      eventKey: `status:${String(updated._id)}:${nextStatus}`,
    });
  }

  return toPrivateDTO(updated);
}

export async function respondToRequest(
  id: string,
  actor: { id: string; name: string; email: string }
): Promise<PrivateRequestDTO> {
  await connectDB();
  const objectId = assertValidObjectId(id);

  const existing = await BloodDonationRequestModel.findById(objectId).lean();
  if (!existing) {
    throw new AppError("Donation request not found.", 404);
  }

  if (existing.requesterId === actor.id) {
    throw new AppError("You cannot respond to your own donation request.", 400);
  }

  if (existing.status !== REQUEST_STATUSES.PENDING) {
    throw new AppError(
      "This donation request is no longer accepting responses.",
      409
    );
  }

  // Enforce unique response per (requestId, donorId) atomically
  try {
    await DonorResponseModel.create({
      requestId: objectId,
      donorId: actor.id,
      donorName: actor.name,
      status: "accepted",
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    ) {
      throw new AppError(
        "You have already responded to this donation request.",
        409
      );
    }
    throw error;
  }

  const updated = await BloodDonationRequestModel.findOneAndUpdate(
    { _id: objectId, status: REQUEST_STATUSES.PENDING },
    {
      $set: {
        status: REQUEST_STATUSES.IN_PROGRESS,
        donorId: actor.id,
        donorName: actor.name,
        donorEmail: actor.email,
      },
      $push: {
        statusHistory: {
          status: REQUEST_STATUSES.IN_PROGRESS,
          changedBy: actor.id,
          changedAt: new Date(),
        },
      },
    },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    await DonorResponseModel.deleteOne({
      requestId: objectId,
      donorId: actor.id,
    });
    throw new AppError(
      "Another donor has already responded to this request.",
      409
    );
  }

  await createNotification({
    recipientId: updated.requesterId,
    actorId: actor.id,
    type: NOTIFICATION_TYPES.DONOR_RESPONDED,
    title: "Your request received a response",
    message: "A donor has stepped forward for your blood donation request.",
    relatedRequestId: String(updated._id),
    actionUrl: `/donation-requests/${String(updated._id)}`,
    eventKey: `respond:${String(updated._id)}:${actor.id}`,
  });

  return toPrivateDTO(updated);
}
