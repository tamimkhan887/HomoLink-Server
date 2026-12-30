# Authorization & RBAC — HemoLink

This document defines the Role-Based Access Control (RBAC) and account status architecture for `blood-donation-server`.

---

## 1. Authentication vs. Authorization

- **Authentication (Stage 08):** Better Auth verifies *who* the user is (`requireAuth`).
- **Authorization (Stage 09):** Our authorization layer verifies whether that user is *active* (`requireActiveUser`) and has a permitted *role* (`requireRoles(...)`).

---

## 2. Roles, Statuses & Defaults

Centralized in `src/modules/authorization/authorization.constants.ts`:
- **Roles:** `"donor"` (default), `"volunteer"`, `"admin"`
- **Statuses:** `"active"` (default), `"blocked"`

---

## 3. Server-Controlled Fields (Better Auth)

Configured in `src/config/auth.ts`:
- `user.additionalFields.role` — `defaultValue: "donor"`, `input: false`
- `user.additionalFields.status` — `defaultValue: "active"`, `input: false`
- `databaseHooks.user.create.before` — Unconditionally enforces `role: "donor"` and `status: "active"` on registration (defense in depth).
- `databaseHooks.user.update.before` — Strips `role` and `status` from any public Better Auth user update payload.
- `session.cookieCache.enabled: false` — Prevents stale cached session metadata.

**Why Better Auth's `admin` plugin was not used:** Our domain requires custom `donor | volunteer | admin` roles, `active | blocked` statuses, and fresh MongoDB lookups via `getAuthorizationContext(userId)` without exposing extra plugin endpoints.

---

## 4. Fresh Authorization Strategy & Middleware Order

```text
requireAuth  →  requireActiveUser  →  requireRoles(...)  →  Controller
```

- `requireActiveUser` always calls `getAuthorizationContext(userId)`, which queries MongoDB directly (projection: `{ _id: 1, role: 1, status: 1 }`) using the shared Mongoose connection.
- **Fail-closed guarantees:**
  - Missing/invalid session → `401 Unauthorized`
  - Deleted authenticated user → `401 Unauthorized`
  - Blocked account → `403 Forbidden` (checked **before** roles)
  - Missing or malformed stored `role`/`status` → `403 Forbidden`
  - Empty `allowedRoles` passed to `requireRoles()` → `403 Forbidden`
  - Database unavailable → `503 Service Unavailable`

---

## 5. Verification Routes (`/api/v1/authorization/*`)

Mounted **only when `NODE_ENV !== "production"`** in `src/app.ts`:

| Method | Path | Allowed Roles |
| --- | --- | --- |
| `GET` | `/api/v1/authorization/me` | `donor`, `volunteer`, `admin` |
| `GET` | `/api/v1/authorization/donor-check` | `donor` only |
| `GET` | `/api/v1/authorization/volunteer-check` | `volunteer` only |
| `GET` | `/api/v1/authorization/admin-check` | `admin` only |
| `GET` | `/api/v1/authorization/staff-check` | `volunteer`, `admin` |

---

## 6. Existing User Migration (`scripts/backfill-user-authorization.ts`)

Backfills missing `role` (`"donor"`) and `status` (`"active"`) without overwriting valid existing values, deleting users, or promoting anyone to admin. Flags invalid values for manual review.

*Take a MongoDB Atlas backup before running against production data.*

```bash
# Preview only (no writes)
npm run migrate:auth-fields -- --dry-run

# Apply backfill
npm run migrate:auth-fields
```

---

## 7. Secure Initial Admin Provisioning (`scripts/provision-admin.ts`)

- Never auto-promotes the first registered user.
- Never hardcodes credentials or exposes a public promotion endpoint.
- Defaults to dry-run mode until `--confirm` is explicitly passed.

```bash
# Dry run (inspects existing admin count and target user)
npm run admin:provision -- --email verified-user@example.com

# Apply promotion
npm run admin:provision -- --email verified-user@example.com --confirm
```

---

## 8. Running Tests

```bash
npm test
```

Runs `tsx --test tests/*.test.ts` using Node's built-in test runner (`node:test` + `node:assert/strict`) with zero extra test dependencies.
