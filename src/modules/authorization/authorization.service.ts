import { ObjectId } from "mongodb";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import { isUserRole, isUserStatus } from "./authorization.constants";
import type {
  AuthorizationContext,
  StoredUserAuthFields,
  UserAuthLookup,
} from "./authorization.types";

/**
 * Default MongoDB lookup using the shared Mongoose connection pool.
 * Fetches only `_id`, `role`, and `status` so no sensitive fields are loaded.
 */
export async function lookupUserAuthorizationById(
  userId: string
): Promise<StoredUserAuthFields | null> {
  const mongooseConn = await connectDB();
  const db = mongooseConn.connection.db;

  if (!db) {
    throw new AppError(
      "Authorization infrastructure is temporarily unavailable",
      503
    );
  }

  const usersCollection = db.collection("user");
  const filter = ObjectId.isValid(userId)
    ? { $or: [{ _id: new ObjectId(userId) }, { id: userId }] }
    : { id: userId };

  const doc = await usersCollection.findOne(filter, {
    projection: { _id: 1, role: 1, status: 1 },
  });

  if (!doc) {
    return null;
  }

  return {
    _id: doc._id,
    role: doc.role,
    status: doc.status,
  };
}

/**
 * Retrieves fresh, authoritative authorization data for an authenticated user ID.
 * - Returns `null` if the user no longer exists (e.g., deleted account).
 * - Throws `403` (fail-closed) if stored role or status is missing or malformed.
 * - Throws `503` if the database infrastructure cannot be reached.
 */
export async function getAuthorizationContext(
  userId: string,
  lookup: UserAuthLookup = lookupUserAuthorizationById
): Promise<AuthorizationContext | null> {
  if (!userId || userId.trim().length === 0) {
    return null;
  }

  let record: StoredUserAuthFields | null;
  try {
    record = await lookup(userId);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(
      `[authorization] Failed to fetch authorization context (${errorName}).`
    );
    throw new AppError(
      "Authorization infrastructure is temporarily unavailable",
      503
    );
  }

  if (!record) {
    return null;
  }

  if (!isUserRole(record.role) || !isUserStatus(record.status)) {
    console.error(
      "[authorization] Invalid or missing role/status detected on user record."
    );
    throw new AppError(
      "You do not have permission to access this resource",
      403
    );
  }

  return {
    userId,
    role: record.role,
    status: record.status,
  };
}
