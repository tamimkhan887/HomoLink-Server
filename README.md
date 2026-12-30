# HemoLink — Blood Donation Application (Server)

Modular backend API for the **HemoLink** Blood Donation Application built with **Express.js**, **TypeScript**, and **MongoDB (Mongoose)**, structured for both local development and **Vercel serverless** deployment.

## Technology Stack

- **Runtime & Framework:** Node.js, Express.js (v5)
- **Language:** TypeScript (strict mode)
- **Database:** MongoDB Atlas with Mongoose (serverless connection reuse)
- **Validation:** Zod (centralized environment validation)
- **Logging:** `morgan`
- **Tooling:** `tsx`, ESLint (`typescript-eslint`)
- **Deployment Target:** Vercel Serverless Functions

## Project Structure

```text
blood-donation-server/
├── api/
│   └── index.ts                 # Vercel serverless entry point
├── docs/
│   ├── architecture.md          # Architecture & conventions documentation
│   └── database-design.md       # Planned collections, enums, and indexes
├── src/
│   ├── app.ts                   # Single Express application setup
│   ├── server.ts                # Local HTTP server startup (connects DB first)
│   ├── config/
│   │   ├── cors.ts              # Origin allow-list CORS config
│   │   ├── database.ts          # Serverless-safe Mongoose connection & status
│   │   └── env.ts               # Zod environment validation
│   ├── modules/
│   │   ├── health/              # GET /api/health & GET /api/health/db
│   │   ├── auth/                # Future Better Auth module
│   │   ├── users/               # Future user/profile management
│   │   ├── donations/           # Future donation requests
│   │   ├── funding/             # Future community funding
│   │   ├── search/              # Future donor search
│   │   ├── chatbot/             # Future Hemo Assistant backend
│   │   └── statistics/          # Future dashboard statistics
│   ├── middlewares/
│   │   ├── error-handler.ts     # Centralized error handler
│   │   └── not-found.ts         # Structured 404 handler
│   ├── utils/                   # AppError and catchAsync
│   └── types/                   # Shared API response types
├── tests/                       # Future automated tests
├── .env.example
├── .gitignore
├── eslint.config.mjs
├── package.json
├── tsconfig.json
└── vercel.json
```

## Environment Setup & MongoDB Atlas

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Create `.env` from `.env.example`:**

   ```bash
   cp .env.example .env
   ```

   Required variables for local server startup:

   ```env
   NODE_ENV=development
   PORT=5000
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>/hemolink?retryWrites=true&w=majority
   ```

   Optional variables (only needed in later stages): `CLIENT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `JWT_SECRET`, `IMGBB_API_KEY`, `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `GEMINI_API_KEY`.

3. **How to obtain a MongoDB Atlas connection string:**
   - Create or open a cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
   - Create a database user with least-privilege access (`readWrite` on your app database).
   - In **Network Access**, allow your local IP (and configure appropriate access for Vercel deployment).
   - Click **Connect → Drivers** and copy the `mongodb+srv://...` connection string.

4. **Configuring the database name in the URI:**
   - Place the database name right after the cluster host and before the `?` query string:
     ```text
     mongodb+srv://<user>:<password>@cluster0.example.mongodb.net/hemolink?retryWrites=true&w=majority
     ```

5. **Run in development mode:**

   ```bash
   npm run dev
   ```

   Local startup validates `MONGODB_URI` and connects to MongoDB **before** listening on `PORT`. If the URI is missing or invalid, startup aborts cleanly without exposing credentials.

## Health Endpoints

- **`GET /api/health`** — Lightweight liveness check (does **not** require MongoDB):
  ```json
  {
    "success": true,
    "message": "Blood Donation API is running"
  }
  ```

- **`GET /api/health/db`** — Database readiness check:
  - **200 OK** when connected:
    ```json
    {
      "success": true,
      "message": "Database connection is healthy",
      "data": { "database": "connected" }
    }
    ```
  - **503 Service Unavailable** when unavailable:
    ```json
    {
      "success": false,
      "message": "Database connection is unavailable",
      "data": { "database": "disconnected" }
    }
    ```

## Vercel Environment Variables

Add `NODE_ENV=production`, `MONGODB_URI`, and `CLIENT_URL` in **Vercel Project Settings → Environment Variables**. Do not commit `.env` or `.env.local`. `vercel.json` routes `/api/health`, `/api/health/(.*)`, and `/api/v1/(.*)` to `/api/index.ts`, which reuses the shared Express app and cached Mongoose connection across warm invocations.

## Security Precautions

- Never commit `.env` or `.env.local`.
- Never log full `MONGODB_URI` values or credentials.
- Health endpoints never expose database names, URIs, credentials, IP addresses, or stack traces.
- Use least-privilege MongoDB Atlas database users and rotate credentials if exposed.

## Troubleshooting Common Connection Failures

- **`MONGODB_URI is required`:** Ensure `.env` exists locally (or variables are set in Vercel).
- **`Invalid MONGODB_URI format`:** Confirm the string starts with `mongodb://` or `mongodb+srv://`.
- **Authentication failed:** Verify database username/password and URL-encode special characters in passwords.
- **Server selection timeout:** Check MongoDB Atlas Network Access IP allow-list and verify your cluster is active.

## Available Scripts

- `npm run dev` — Start local server with hot reload via `tsx watch`
- `npm run build` — Compile TypeScript to `dist/`
- `npm run start` — Run compiled production server (`dist/src/server.js`)
- `npm run lint` — Run ESLint across TypeScript source files
- `npm run typecheck` — Run strict TypeScript type checking without emitting files

## Authentication (Better Auth)

Authentication is powered by **Better Auth** using the official MongoDB adapter reusing the shared Mongoose connection (`src/config/auth.ts`).

- Required env vars: `BETTER_AUTH_SECRET` (min 32 chars; generate with `openssl rand -base64 32`), `BETTER_AUTH_URL`, and `FRONTEND_URL`.
- Auth endpoints: `/api/auth/*` (`sign-up/email`, `sign-in/email`, `sign-out`, `get-session`).
- Protected test endpoint: `GET /api/v1/auth/me` (requires valid session cookie; returns `401` otherwise).

See [`docs/authentication.md`](./docs/authentication.md) for full details, `curl` examples, and Vercel cross-origin cookie considerations.

## Documentation

- [`docs/architecture.md`](./docs/architecture.md) — Modular structure, request lifecycle, and entry points
- [`docs/database-design.md`](./docs/database-design.md) — Planned collections, enums, relationships, and indexes
- [`docs/authentication.md`](./docs/authentication.md) — Better Auth configuration, endpoints, CORS, and cookies
- [`docs/authorization.md`](./docs/authorization.md) — RBAC roles, statuses, middleware, migration, and admin provisioning
