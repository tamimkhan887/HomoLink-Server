import type { Db, MongoClient } from "mongodb";
import {
  USER_ROLES,
  USER_STATUSES,
} from "../modules/authorization/authorization.constants";
import { connectDB } from "./database";
import { assertAuthEnvConfigured, isProduction } from "./env";

async function createAuthInstance(
  db: Db,
  client: MongoClient,
  config: ReturnType<typeof assertAuthEnvConfigured>
) {
  // Dynamically import ESM-only better-auth so CommonJS builds work cleanly on Vercel
  const [{ betterAuth }, { mongodbAdapter }] = await Promise.all([
    import("better-auth"),
    import("better-auth/adapters/mongodb"),
  ]);

  return betterAuth({
    appName: "HemoLink",
    baseURL: config.baseUrl,
    basePath: "/api/auth",
    secret: config.secret,
    trustedOrigins: config.trustedOrigins,
    database: mongodbAdapter(db, {
      client,
    }),
    emailAndPassword: {
      enabled: true,
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: USER_ROLES.DONOR,
          input: false,
        },
        status: {
          type: "string",
          required: false,
          defaultValue: USER_STATUSES.ACTIVE,
          input: false,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            // Defense in depth: public registrations always start as active donor.
            return {
              data: {
                ...user,
                role: USER_ROLES.DONOR,
                status: USER_STATUSES.ACTIVE,
              },
            };
          },
        },
        update: {
          before: async (user) => {
            // Defense in depth: strip server-controlled authorization fields
            // from any public Better Auth user update payload.
            const safeData = { ...user } as Record<string, unknown>;
            delete safeData.role;
            delete safeData.status;
            return {
              data: safeData,
            };
          },
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // refresh session once per day of activity
      cookieCache: {
        enabled: false,
      },
    },
    advanced: {
      useSecureCookies: isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: isProduction ? "none" : "lax",
        secure: isProduction,
      },
    },
  });
}

export type AuthInstance = Awaited<ReturnType<typeof createAuthInstance>>;

interface AuthCache {
  instance: AuthInstance | null;
  promise: Promise<AuthInstance> | null;
}

const globalForAuth = globalThis as typeof globalThis & {
  __betterAuthCache?: AuthCache;
};

const authCache: AuthCache = globalForAuth.__betterAuthCache ?? {
  instance: null,
  promise: null,
};

globalForAuth.__betterAuthCache = authCache;

/**
 * Returns the singleton Better Auth instance backed by the shared Mongoose
 * MongoDB connection. Safe for concurrent cold starts on Vercel serverless.
 */
export async function getAuth(): Promise<AuthInstance> {
  if (authCache.instance) {
    return authCache.instance;
  }

  if (!authCache.promise) {
    authCache.promise = (async () => {
      const config = assertAuthEnvConfigured();
      const mongooseConn = await connectDB();
      const db = mongooseConn.connection.db;

      if (!db) {
        throw new Error(
          "Native MongoDB database object is unavailable from the Mongoose connection."
        );
      }

      const client = mongooseConn.connection.getClient();
      return createAuthInstance(db, client, config);
    })();
  }

  try {
    authCache.instance = await authCache.promise;
    return authCache.instance;
  } catch (error) {
    authCache.instance = null;
    authCache.promise = null;
    throw error;
  }
}
