# HemoLink — Blood Donation Platform (Server)

Modular **Express.js 5 + TypeScript + MongoDB (Mongoose)** backend API for **HemoLink**, a community-driven voluntary blood donation platform for Bangladesh. Designed for both local development and **Vercel serverless** deployment.

## Links
- **Live API URL:** `<!-- Add deployed backend URL here -->`
- **Frontend Repository:** `<!-- Add blood-donation-client repository URL here -->`
- **Live Client URL:** `<!-- Add deployed frontend URL here -->`

---

## Key Features & Modules
- **Authentication (`Better Auth` + `HS256 JWT`):**
  - Session-based email/password auth mounted at `/api/auth/{*splat}` before `express.json()`.
  - Standard RFC 7519 `HS256` JWT signing & verification (`jwt.service.ts`) with `crypto.timingSafeEqual`, `alg: "none"` rejection, and expiration checks.
  - `requireAuth` accepts either `Authorization: Bearer <token>` or Better Auth session cookies (failing closed with `401` on invalid/expired Bearer headers).
- **Role-Based Access Control (RBAC):**
  - Server-controlled roles (`donor`, `volunteer`, `admin`) and account statuses (`active`, `blocked`).
  - Public signup always assigns `role: "donor"` and `status: "active"` (`input: false` + database hooks).
  - `requireActiveUser` queries MongoDB for fresh role and status on every protected request so blocking or demotion takes effect immediately.
- **User & Donor Profiles (`profile`, `donor`, `upload`):**
  - Unified profile management (`name`, `bloodGroup`, `district`, `upazila`, `phone`, `city`, `address`, `imageUrl`) synced with the Better Auth `user` collection and `donor_profiles`.
  - Server-side ImgBB avatar upload via Multer memory storage (≤ 2 MB, image validation).
- **Public Donor Discovery (`donor`):**
  - Optimized MongoDB aggregation pipeline searching `name`, `district`, `upazila`, and `city` with early `$match` filtering before correlated `user` lookups and strict privacy projections (never exposes email, phone, or street addresses publicly).
- **Blood Donation Requests (`donations`):**
  - Full lifecycle (`pending` → `inprogress` → `done` / `canceled`) with strict Zod validation, atomic conditional transitions, donor responses, owner/admin editing, and staff (`admin` + `volunteer`) status updates.
- **Notifications (`notifications`):**
  - Event-driven notifications for request responses and status changes, unread counts, mark-as-read, and user preferences.
- **Volunteer & Admin Dashboards (`statistics`, `admin`):**
  - Real MongoDB counts and `$sum` aggregations including `totalUsers`, `totalDonors`, `totalFunding`, `totalRequests`, status breakdowns, and blood group demand.
  - Admin user management (search, role/status filter, pagination, block/unblock, promote to volunteer/admin with self-block and last-admin protections) and append-only `admin_audit_logs`.
- **Voluntary Contributions — SSLCommerz (`payment`):**
  - Hosted SSLCommerz v4 checkout (`sandbox` / `live` via `SSLCOMMERZ_IS_LIVE`), server-to-server `validationserverAPI.php` verification matching `tran_id`, `currency`, and numeric `amount`, and atomic idempotent transitions (`PENDING` → `SUCCESS` / `FAILED` / `CANCELLED`).
- **Hemo Assistant — Gemini AI (`ai`):**
  - Calls Google's official REST API (`v1beta/models/{GEMINI_MODEL}:generateContent`) strictly from the backend using `x-goog-api-key`.
  - Context-aware, privacy-minimized retrieval (counts & anonymized summaries only), mandatory medical-safety system instructions, separate `ai_conversations` / `ai_messages` collections, duplicate-message prevention, and persistent MongoDB TTL rate limiting (20 messages / 10 min per user).
- **Reports, Analytics & PDF Export (`reports`):**
  - Admin-only MongoDB aggregations filterable by `startDate`, `endDate`, `bloodGroup`, `district`, and `status`.
  - Pure-TypeScript binary **PDF 1.4** generator (`pdf-generator.ts`) with zero native dependencies (Vercel serverless safe), HemoLink branding, metrics, tables, empty-data notices, and page numbers.

---

## Technology Stack
- **Runtime & Framework:** Node.js `20+`, Express `5.3.0`, TypeScript `6.0.3` (`NodeNext`)
- **Database:** MongoDB Atlas with Mongoose `9.14.2` (`dbName: "Homolink"`) and serverless connection reuse (with public DNS SRV fallback for restricted local ISP DNS)
- **Authentication:** `better-auth` `1.7.32` (MongoDB adapter) + built-in Node `crypto` HS256 JWTs
- **Validation:** `zod` `4.6.7`
- **Uploads & Logging:** `multer`, `morgan`, `cors`, `dotenv`
- **Testing:** Node built-in test runner (`node:test`) via `tsx --test`

---

## Project Structure

```text
blood-donation-server/
├── api/index.ts                # Vercel serverless entry point
├── scripts/                    # Admin provisioning & auth-field backfill scripts
├── src/
│   ├── config/                 # env.ts, database.ts, cors.ts, auth.ts
│   ├── constants/              # blood-groups.ts
│   ├── middlewares/            # error-handler.ts, not-found.ts
│   ├── modules/
│   │   ├── admin/              # dashboard, users, requests, audit logs
│   │   ├── ai/                 # Gemini service, context builder, persistence, rate limit
│   │   ├── auth/               # requireAuth (JWT + session), jwt.service, /me, /context, /jwt
│   │   ├── authorization/      # roles, statuses, permissions, requireActiveUser, requireRoles
│   │   ├── donation-history/   # verified donation records
│   │   ├── donations/          # blood requests & donor responses
│   │   ├── donor/              # public donor search & own donor profile
│   │   ├── health/             # /api/health & /api/health/db
│   │   ├── notifications/      # notifications & preferences
│   │   ├── payment/            # SSLCommerz checkout, callbacks, IPN, history
│   │   ├── profile/            # user profile & avatar sync
│   │   ├── reports/            # aggregations & pure-TS PDF 1.4 export
│   │   ├── statistics/         # /api/dashboard/donor & /api/dashboard/volunteer
│   │   └── upload/             # Multer + ImgBB server upload
│   ├── utils/                  # appError.ts, catchAsync.ts
│   ├── app.ts                  # Express app creation, security headers, route mounts
│   └── server.ts               # Local HTTP listener (connects DB before listening)
├── tests/                      # 15 test suites (53 unit tests)
├── .env.example
├── vercel.json
└── package.json
```

---

## API Overview

| Prefix | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health`, `/api/health/db` | Public | Server & MongoDB health checks |
| `/api/auth/{*splat}` | Public / Session | Better Auth endpoints (signup, login, logout, session) |
| `GET /api/v1/auth/me`, `/context` | Auth | Current user & fresh role/status/permissions |
| `POST /api/v1/auth/jwt` | Auth + Active | Issue signed HS256 Bearer JWT |
| `/api/profiles/me` (`GET`, `PATCH`, `POST /avatar`) | Auth + Active | Own profile & ImgBB avatar upload |
| `GET /api/donors`, `GET /api/donors/:id` | Public | Donor discovery (search, filter, paginate) |
| `GET/PUT /api/donors/me`, `PATCH /availability` | Auth + Active | Manage own donor profile & availability |
| `GET /api/requests`, `GET /api/requests/:id` | Public / Auth | Pending listing & request details |
| `POST /api/requests`, `PATCH /:id`, `PATCH /:id/status`, `POST /:id/respond` | Auth + Active | Request CRUD & lifecycle (blocked users get `403`) |
| `/api/notifications/*` | Auth + Active | Notifications, unread count, read status, preferences |
| `GET /api/dashboard/donor` | Donor | Donor overview stats |
| `GET /api/dashboard/volunteer` | Volunteer / Admin | Volunteer overview (users, donors, funding, requests, demand) |
| `GET /api/admin/requests` | Volunteer / Admin | All blood donation requests (paginated) |
| `/api/admin/*` | Admin only | Dashboard, users, status/role updates, payments, reports, PDF export, audit logs |
| `/api/payments/*` | Public / Auth / Gateway | SSLCommerz initiate, callbacks, IPN, public verified list, my history |
| `GET /api/ai/suggestions` | Public | Suggested prompts |
| `/api/ai/chat`, `/api/ai/conversations/*` | Auth + Active | Gemini chat & owner-scoped conversation history |

---

## Local Setup

### Prerequisites
- Node.js `20+`
- MongoDB Atlas connection string

### Installation

```bash
git clone <your-server-repo-url>
cd blood-donation-server
npm install
```

### Environment Variables
Create a `.env` file in the root of `blood-donation-server/` (copy from `.env.example`):

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=
CLIENT_URL=http://localhost:3000
FRONTEND_URL=http://localhost:3000
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:5000
JWT_SECRET=
IMGBB_API_KEY=
SSLCOMMERZ_STORE_ID=
SSLCOMMERZ_STORE_PASSWORD=
SSLCOMMERZ_IS_LIVE=false
GEMINI_API_KEY=
GEMINI_MODEL=gemma-4-26b-a4b-it
```

> **Security:** Never commit `.env` or expose any of these variables to the frontend. Generate `BETTER_AUTH_SECRET` / `JWT_SECRET` with `openssl rand -base64 32`.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start dev server with `tsx watch` |
| `npm run typecheck` | Run `tsc --noEmit` strict type check |
| `npm run lint` | Run ESLint |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Start compiled production server |
| `npm test` | Run automated tests (`tsx --test tests/*.test.ts`) |
| `npm run admin:provision` | Provision initial admin account securely |
| `npm run migrate:auth-fields` | Idempotent backfill for user `role`/`status` fields |

---

## Security Highlights
- `x-powered-by` disabled; `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` enabled on all responses.
- Strict CORS allowlist driven by `FRONTEND_URL` / `CLIENT_URL` with `credentials: true`.
- Stack traces and internal error messages are hidden in production (`NODE_ENV=production`).
- All request bodies, query params, and state transitions validated with strict Zod schemas.
- Blocked accounts (`status: "blocked"`) receive `403 Forbidden` immediately on every protected endpoint.

---

## Deployment (Vercel)
1. Import `blood-donation-server` into Vercel.
2. Add all required environment variables from `.env.example` (set `NODE_ENV=production`, `BETTER_AUTH_URL` to your deployed backend URL, and `CLIENT_URL`/`FRONTEND_URL` to your deployed frontend URL).
3. `vercel.json` routes all `/api/*` endpoints through `api/index.ts`.
4. Verify live deployment with `GET /api/health` and `GET /api/health/db`.
