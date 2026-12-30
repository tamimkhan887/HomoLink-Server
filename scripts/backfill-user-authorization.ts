import { connectDB, disconnectDB } from "../src/config/database";
import {
  isUserRole,
  isUserStatus,
  USER_ROLES,
  USER_STATUSES,
} from "../src/modules/authorization/authorization.constants";

interface MigrationSummary {
  scanned: number;
  updated: number;
  skipped: number;
  invalidRoles: number;
  invalidStatuses: number;
  dryRun: boolean;
}

interface UserCollectionLike {
  find: () => {
    toArray: () => Promise<Array<{ _id: unknown; role?: unknown; status?: unknown }>>;
  };
  updateOne: (
    filter: { _id: unknown },
    update: { $set: Record<string, string> }
  ) => Promise<unknown>;
}

/**
 * Pure idempotent backfill logic, exported for isolated unit testing.
 * - Never overwrites valid existing roles or statuses.
 * - Never promotes any user to admin or volunteer.
 * - Never deletes users or touches passwords/sessions/accounts.
 */
export async function backfillUserAuthorization(
  usersCollection: UserCollectionLike,
  options: { dryRun?: boolean } = {}
): Promise<MigrationSummary> {
  const dryRun = Boolean(options.dryRun);
  const docs = await usersCollection.find().toArray();

  const summary: MigrationSummary = {
    scanned: docs.length,
    updated: 0,
    skipped: 0,
    invalidRoles: 0,
    invalidStatuses: 0,
    dryRun,
  };

  for (const doc of docs) {
    const updates: Record<string, string> = {};

    if (doc.role === undefined || doc.role === null) {
      updates.role = USER_ROLES.DONOR;
    } else if (!isUserRole(doc.role)) {
      summary.invalidRoles += 1;
    }

    if (doc.status === undefined || doc.status === null) {
      updates.status = USER_STATUSES.ACTIVE;
    } else if (!isUserStatus(doc.status)) {
      summary.invalidStatuses += 1;
    }

    if (Object.keys(updates).length === 0) {
      summary.skipped += 1;
      continue;
    }

    if (!dryRun) {
      await usersCollection.updateOne({ _id: doc._id }, { $set: updates });
    }
    summary.updated += 1;
  }

  return summary;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const conn = await connectDB();
  const db = conn.connection.db;

  if (!db) {
    throw new Error("Native MongoDB database object is unavailable.");
  }

  try {
    const summary = await backfillUserAuthorization(db.collection("user"), {
      dryRun,
    });
    console.info("[migration] Backfill summary:", JSON.stringify(summary));
    if (summary.invalidRoles > 0 || summary.invalidStatuses > 0) {
      console.warn(
        "[migration] Some users have invalid role/status values and require manual review."
      );
    }
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Migration failed";
    console.error(`[migration] Error: ${message}`);
    process.exit(1);
  });
}
