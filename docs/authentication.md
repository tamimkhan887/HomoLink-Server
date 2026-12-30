# Authentication Architecture — HemoLink

This document describes the **Better Auth** integration in `blood-donation-server`.

---

## 1. Architecture Overview

- **Single auth system:** Better Auth (`better-auth` v1.7.x) handles registration, login, logout, password hashing, and session management.
- **No competing auth libraries:** No Passport, bcrypt, or custom JWT authentication is used.
- **Database reuse:** `src/config/auth.ts` reuses the shared Mongoose connection via `connectDB()`, passing `mongooseConn.connection.db` and `mongooseConn.connection.getClient()` to `mongodbAdapter(db, { client })`. No duplicate MongoDB connection pool is created.
- **Serverless-safe singleton:** `getAuth()` caches `{ instance, promise }` on `globalThis.__betterAuthCache`. Concurrent cold starts share one promise, and initialization failures reset the cache so later requests can retry.

---

## 2. Better Auth Configuration (`src/config/auth.ts`)

- `appName`: `"HemoLink"`
- `baseURL`: `BETTER_AUTH_URL`
- `basePath`: `"/api/auth"`
- `secret`: `BETTER_AUTH_SECRET`
- `trustedOrigins`: Derived from `FRONTEND_URL` / `CLIENT_URL`
- `emailAndPassword.enabled`: `true` (uses Better Auth's built-in password hashing)
- `session.expiresIn`: `604800` seconds (7 days)
- `session.updateAge`: `86400` seconds (1 day)
- `advanced.useSecureCookies`: `true` in production (`NODE_ENV === "production"`)
- `advanced.defaultCookieAttributes`: `httpOnly: true`, `sameSite: "none"` in production (`"lax"` in development), `secure: true` in production

---

## 3. Required Environment Variables

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/hemolink?retryWrites=true&w=majority
BETTER_AUTH_SECRET=<at-least-32-character-random-secret>
BETTER_AUTH_URL=http://localhost:5000
FRONTEND_URL=http://localhost:3000
CLIENT_URL=http://localhost:3000
```

Generate a strong secret:

```bash
openssl rand -base64 32
```

---

## 4. Middleware Ordering (`src/app.ts`)

1. `application.disable("x-powered-by")`
2. `cors(corsOptions)` (explicit trusted origins, `credentials: true`)
3. `morgan(...)`
4. `application.all("/api/auth/{*splat}", ...)` → Better Auth `toNodeHandler(auth)` **(mounted BEFORE `express.json()` so raw request bodies remain intact)**
5. `express.json({ limit: "1mb" })` & `express.urlencoded({ extended: true })`
6. `/api/health` (`healthRouter`)
7. `/api/v1/auth` (`authRouter` with `requireAuth`)
8. `notFoundHandler` & `errorHandler`

---

## 5. Available Endpoints

### Better Auth Routes (`/api/auth/*`)
- `POST /api/auth/sign-up/email` — Register with email/password
- `POST /api/auth/sign-in/email` — Sign in and issue HttpOnly session cookie
- `POST /api/auth/sign-out` — Revoke session & clear cookie
- `GET /api/auth/get-session` — Retrieve current Better Auth session

### Application-Owned Protected Route (`/api/v1/auth/*`)
- `GET /api/v1/auth/me` — Protected by `requireAuth`. Returns `401` without a valid session, or `200` with `{ id, name, email }`.

---

## 6. Local `curl` Testing Examples

```bash
# 1. Register
curl -i -c cookies.txt -X POST http://localhost:5000/api/auth/sign-up/email \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:3000" \
  -d '{"name":"Test Donor","email":"donor@example.com","password":"StrongPassword123!"}'

# 2. Sign in
curl -i -c cookies.txt -X POST http://localhost:5000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:3000" \
  -d '{"email":"donor@example.com","password":"StrongPassword123!"}'

# 3. Get Better Auth session
curl -i -b cookies.txt http://localhost:5000/api/auth/get-session

# 4. Call protected application endpoint
curl -i -b cookies.txt http://localhost:5000/api/v1/auth/me

# 5. Sign out
curl -i -b cookies.txt -c cookies.txt -X POST http://localhost:5000/api/auth/sign-out \
  -H "Origin: http://localhost:3000"
```

---

## 7. CORS & Cookie Considerations for Vercel Deployment

- Browser credentialed requests require **exact origin matches** (`Access-Control-Allow-Origin` cannot be `*`).
- Set `FRONTEND_URL` and `BETTER_AUTH_URL` to production **HTTPS** URLs in Vercel Project Settings.
- **Cross-site cookie risk:** If the frontend and backend are deployed on **different registrable domains** (e.g., two separate `*.vercel.app` domains), modern browsers may restrict third-party `SameSite=None; Secure` cookies (especially Safari ITP). For reliable production cookies, prefer either:
  - A **shared parent domain** (e.g., `app.example.com` and `api.example.com`), or
  - A **same-origin reverse proxy / Next.js rewrite** forwarding `/api/auth/*` and `/api/v1/*` to the backend.
- Do not assume production cookies work until verified on the deployed domains.

---

## 8. Security Precautions & Future Work

- Never log secrets, raw passwords, cookies, or tokens.
- Never trust client-supplied user IDs for identity; always read from `req.auth.user` populated by `requireAuth`.
- Never return password hashes or internal session tokens from application endpoints.
- **Common errors:**
  - `BETTER_AUTH_SECRET must be set and at least 32 characters long` — generate with `openssl rand -base64 32`.
  - `Origin not allowed by CORS` — ensure `FRONTEND_URL` matches the exact browser origin (no trailing slash).
  - `401 Unauthorized` on `/api/v1/auth/me` — ensure cookies/credentials are sent (`credentials: "include"` on frontend fetches).
- **Future stage:** Administrative user management endpoints (listing, pagination, role changes, blocking) will build on top of `requireAuth`, `requireActiveUser`, and `requireAdmin`. See [`docs/authorization.md`](./authorization.md) for the implemented RBAC system.
