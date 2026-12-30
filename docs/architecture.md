# Backend Architecture

This document outlines the architecture and conventions for the **HemoLink** (`blood-donation-server`) backend API.

## Modular Architecture

Feature domains live under `src/modules/<module>/`:

- `auth/` — Authentication & session management
- `users/` — User accounts, profiles, roles, and moderation
- `donations/` — Blood donation requests and status lifecycle
- `funding/` — Community contributions & payment callbacks
- `search/` — Donor lookup and filtering
- `chatbot/` — Hemo Assistant backend integration
- `statistics/` — Dashboard counts and demand analytics

Each module can be organized into `*.route.ts`, `*.controller.ts`, `*.service.ts`, `*.model.ts`, `*.validation.ts`, and `*.types.ts` as features are implemented.

Shared cross-cutting concerns live in:
- `src/config/` — Environment parsing, CORS allow-list, and MongoDB connection utility
- `src/middlewares/` — Express 404 and global error handlers
- `src/services/` — Shared third-party integrations (ImgBB, SSLCommerz, Gemini)
- `src/utils/` — `AppError` and `catchAsync`
- `src/types/` — Shared API response interfaces
- `src/constants/` — Shared enumerations and constants

## Request Lifecycle

1. Request enters via `src/server.ts` (local) or `api/index.ts` (Vercel serverless).
2. Both entry points share the **single Express application instance** exported from `src/app.ts`.
3. Middleware pipeline executes in order:
   - `x-powered-by` disabled
   - CORS validation against `CLIENT_URL` allowed origins
   - JSON (`1mb` limit) and URL-encoded body parsing
   - Request logging (`morgan`)
   - Route handlers (`/api/health`, future `/api/v1/*` routers)
   - `notFoundHandler` (structured 404 JSON response)
   - `errorHandler` (structured error JSON response)

## Database Connection Strategy

`src/config/database.ts` implements `connectDB()` using Mongoose with a cached connection/promise on `globalThis`:
- Prevents opening redundant connections across warm serverless invocations.
- Clears the cached promise if connection fails so future requests can retry.
- Sets `bufferCommands: false` and `maxPoolSize: 10`.
- Is **not** required for `GET /api/health` so liveness checks always succeed immediately without database coupling.

## Local vs. Serverless Entry Points

- **`src/app.ts`**: Pure Express app construction and middleware registration. Contains no `.listen()` call.
- **`src/server.ts`**: Local entry point. Optionally connects to MongoDB when `MONGODB_URI` is provided, binds `app.listen(env.port)`, and performs graceful shutdown on `SIGINT`/`SIGTERM`.
- **`api/index.ts`**: Vercel serverless entry point. Re-exports `app` from `src/app.ts`. `vercel.json` rewrites `/api/health` and `/api/v1/*` to `/api/index.ts`.

## Environment Configuration

All environment variables are read and normalized in `src/config/env.ts` via `dotenv`:
- `PORT`, `NODE_ENV`
- `MONGODB_URI`
- `CLIENT_URL` (supports comma-separated allowed origins; defaults to `http://localhost:3000`)
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `JWT_SECRET`
- `IMGBB_API_KEY`
- `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`
- `GEMINI_API_KEY`

No secrets are committed to version control or exposed to the frontend client. `.env.example` contains empty placeholders only.

## Error Response Conventions

All error responses follow a consistent JSON envelope:

```json
{
  "success": false,
  "message": "Human-readable error message",
  "error": {
    "path": "/api/unknown",
    "method": "GET"
  }
}
```

- Stack traces are included **only** when `NODE_ENV !== "production"`.
- Operational errors throw `AppError(message, statusCode)`.
- Async route handlers wrap logic with `catchAsync(handler)` to forward rejected promises cleanly to `errorHandler`.
