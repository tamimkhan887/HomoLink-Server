import { connectDB, disconnectDB } from "../src/config/database";
import {
  USER_ROLES,
  USER_STATUSES,
} from "../src/modules/authorization/authorization.constants";

function getArgValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  return process.argv[index + 1]?.trim();
}

/**
 * Controlled initial admin provisioning script.
 * - Requires an explicit existing user email via `--email`.
 * - Runs in dry-run mode unless `--confirm` is explicitly passed.
 * - Never auto-runs on server startup or deployment.
 */
async function main(): Promise<void> {
  const email = getArgValue("--email")?.toLowerCase();
  const confirmed = process.argv.includes("--confirm");
  const dryRun = !confirmed || process.argv.includes("--dry-run");

  if (!email) {
    throw new Error(
      "Usage: npm run admin:provision -- --email user@example.com [--confirm] [--dry-run]"
    );
  }

  const conn = await connectDB();
  const db = conn.connection.db;

  if (!db) {
    throw new Error("Native MongoDB database object is unavailable.");
  }

  try {
    const users = db.collection("user");
    const existingAdminCount = await users.countDocuments({
      role: USER_ROLES.ADMIN,
    });
    const target = await users.findOne(
      { email },
      { projection: { _id: 1, role: 1, status: 1 } }
    );

    if (!target) {
      throw new Error("Target user account was not found.");
    }

    console.info(
      `[admin:provision] Existing admin count: ${existingAdminCount}`
    );
    console.info(
      `[admin:provision] Target current state: role=${String(target.role ?? "unset")}, status=${String(target.status ?? "unset")}`
    );

    if (dryRun) {
      console.info(
        "[admin:provision] Dry run only. Pass --confirm to apply promotion to admin."
      );
      return;
    }

    await users.updateOne(
      { _id: target._id },
      {
        $set: {
          role: USER_ROLES.ADMIN,
          status: USER_STATUSES.ACTIVE,
        },
      }
    );

    console.info("[admin:provision] User promoted to active admin.");
  } finally {
    await disconnectDB();
  }
}

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "Admin provisioning failed";
  console.error(`[admin:provision] Error: ${message}`);
  process.exit(1);
});
