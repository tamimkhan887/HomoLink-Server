import { app } from "./app";
import { getAuth } from "./config/auth";
import { connectDB, disconnectDB } from "./config/database";
import { assertAuthEnvConfigured, assertMongoUriConfigured, env } from "./config/env";

async function startServer(): Promise<void> {
  try {
    assertMongoUriConfigured(env.mongodbUri);
    assertAuthEnvConfigured();
    await connectDB();
    await getAuth();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Server initialization failed.";
    // Never log raw URIs, secrets, or credentials on startup failure.
    console.error(`[server] Startup aborted: ${message}`);
    process.exit(1);
  }

  const server = app.listen(env.port, () => {
    console.info(
      `[server] Blood Donation API listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.info(`[server] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

void startServer();
