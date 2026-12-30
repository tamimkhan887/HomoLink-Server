import dns from "node:dns";
import mongoose from "mongoose";
import { assertMongoUriConfigured, env } from "./env";

export type DatabaseStatus =
  | "disconnected"
  | "connected"
  | "connecting"
  | "disconnecting";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  listenersRegistered: boolean;
}

const globalForMongoose = globalThis as typeof globalThis & {
  __mongooseCache?: MongooseCache;
};

const cached: MongooseCache = globalForMongoose.__mongooseCache ?? {
  conn: null,
  promise: null,
  listenersRegistered: false,
};

globalForMongoose.__mongooseCache = cached;

const READY_STATE_MAP: Record<number, DatabaseStatus> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

function registerConnectionListeners(): void {
  if (cached.listenersRegistered) {
    return;
  }

  mongoose.connection.on("connected", () => {
    console.info("[database] MongoDB connection established.");
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[database] MongoDB connection disconnected.");
  });

  mongoose.connection.on("error", (error: unknown) => {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`[database] MongoDB connection error (${errorName}).`);
  });

  cached.listenersRegistered = true;
}

/**
 * Returns the current Mongoose connection status based on readyState.
 */
export function getDatabaseStatus(): DatabaseStatus {
  return READY_STATE_MAP[mongoose.connection.readyState] ?? "disconnected";
}

/**
 * Convenience boolean check for active MongoDB connectivity.
 */
export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Connects to MongoDB with serverless-safe connection and promise reuse.
 * - First call establishes a connection.
 * - Concurrent calls share the same in-flight promise.
 * - Subsequent calls reuse the active connection.
 * - Failures clear the cached promise so retries can succeed.
 */
export async function connectDB(): Promise<typeof mongoose> {
  const uri = assertMongoUriConfigured(env.mongodbUri);
  registerConnectionListeners();

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = (async () => {
      const options = {
        dbName: "Homolink",
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      };
      try {
        return await mongoose.connect(uri, options);
      } catch (error) {
        const isSrvDnsError =
          uri.startsWith("mongodb+srv://") &&
          error instanceof Error &&
          (error.message.includes("querySrv ECONNREFUSED") ||
            error.message.includes("querySrv ENOTFOUND"));

        if (!isSrvDnsError) {
          throw error;
        }

        // Local ISP/router DNS can refuse MongoDB Atlas SRV lookups; retry via public DNS.
        console.warn(
          "[database] SRV DNS lookup refused by system resolver; retrying with public DNS fallback."
        );
        dns.setServers(["8.8.8.8", "1.1.1.1"]);
        return await mongoose.connect(uri, options);
      }
    })();
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.conn = null;
    cached.promise = null;
    throw error;
  }
}

/**
 * Gracefully disconnects from MongoDB (used on local process shutdown only).
 */
export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  cached.conn = null;
  cached.promise = null;
}
