import { app } from "./app";
import { connectDB, disconnectDB } from "./config/database";
import { env } from "./config/env";

async function startServer(): Promise<void> {
  if (env.mongodbUri) {
    try {
      await connectDB();
      console.log("MongoDB connected successfully");
    } catch (error) {
      console.error("Failed to connect to MongoDB on startup:", error);
      process.exit(1);
    }
  } else {
    console.warn(
      "MONGODB_URI is not set. Starting server without database connection (health endpoint remains available)."
    );
  }

  const server = app.listen(env.port, () => {
    console.log(
      `Blood Donation API listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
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
