# Database Design Plan — HemoLink

> **Status:** Proposed schema design only. No domain Mongoose models, CRUD routes, authentication collections, or payment handlers are implemented in this stage.

---

## 1. Core Architecture Rules

- **Better Auth owns authentication collections** (`user`, `session`, `account`, `verification`). Do **not** create a conflicting Mongoose `User` authentication model.
- Keep authentication identity separate from application-specific profile metadata where appropriate.
- Store document references consistently (`ObjectId` or Better Auth string user ID, documented per field).
- Store all timestamps and dates as MongoDB `Date` values.
- Store monetary amounts as **integer minor units** (e.g., paisa/cents) — never floating-point numbers.
- Never store secrets, passwords, payment gateway credentials, or raw tokens in business documents or logs.
- Use **atomic conditional updates** (e.g., `findOneAndUpdate({ _id, status: "pending" }, ...)`) for donation request status transitions.
- Design queries for **pagination** and **server-side filtering** from day one.

---

## 2. Shared Enumerations

- **User Roles:** `"donor" | "volunteer" | "admin"`
- **Account Statuses:** `"active" | "blocked"`
- **Donation Request Statuses:** `"pending" | "inprogress" | "done" | "canceled"`
- **Blood Groups:** `"A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-"`

---

## 3. Planned Collections & Relationships

### 3.1 Better Auth-Managed Collections *(External Ownership)*
- **`user`**, **`session`**, **`account`**, **`verification`**
- Managed strictly by Better Auth; `email` has a **unique** index managed by the auth adapter.
- Application references link to the Better Auth user ID (`authUserId` / `requesterId`).

### 3.2 User Profile & Application Metadata (`user_profiles`)
- **Fields:** `authUserId` (unique ref → Better Auth user), `displayName`, `avatarUrl`, `bloodGroup`, `district`, `upazila`, `role` (`donor` | `volunteer` | `admin`), `status` (`active` | `blocked`), `createdAt`, `updatedAt`.
- **Indexes:** `{ authUserId: 1 }` (unique), `{ bloodGroup: 1, district: 1, upazila: 1, status: 1 }` (donor search), `{ role: 1, status: 1 }`.

### 3.3 Blood Donation Requests (`donation_requests`)
- **Fields:** `requesterId` (ref → user), `requesterName`, `requesterEmail`, `recipientName`, `recipientDistrict`, `recipientUpazila`, `hospitalName`, `hospitalAddress`, `bloodGroup`, `donationDate` (`Date`), `donationTime` (string `HH:mm`), `message`, `status` (`pending` | `inprogress` | `done` | `canceled`), `donorId` (nullable ref → user), `donorName`, `donorEmail`, `createdAt`, `updatedAt`.
- **Indexes:**
  - `{ status: 1 }`
  - `{ bloodGroup: 1 }`
  - `{ createdAt: -1 }`
  - `{ requesterId: 1, createdAt: -1 }`
  - Compound filter: `{ status: 1, bloodGroup: 1, recipientDistrict: 1, createdAt: -1 }`

### 3.4 Funding / Monetary Donations (`fundings`)
- **Fields:** `userId` (ref → user), `donorName`, `donorEmail`, `amountMinor` (integer minor units), `currency` (e.g., `"BDT"`), `transactionId` (unique ref → payment transaction), `status`, `createdAt`.
- **Indexes:** `{ userId: 1, createdAt: -1 }`, `{ transactionId: 1 }` (unique).

### 3.5 Payment Transactions (`payment_transactions`)
- **Fields:** `transactionId` (unique string), `provider` (e.g., `"sslcommerz"`), `fundingId` (ref → funding), `amountMinor` (integer minor units), `currency`, `status` (`initiated` | `paid` | `failed` | `canceled`), `gatewayRef`, `verifiedAt` (`Date`), `createdAt`, `updatedAt`.
- **Indexes:** `{ transactionId: 1 }` (unique), `{ status: 1 }`, `{ createdAt: -1 }`.

### 3.6 Contact Messages (`contact_messages`)
- **Fields:** `name`, `email`, `subject`, `message`, `status` (`new` | `read` | `resolved`), `createdAt`.
- **Indexes:** `{ status: 1, createdAt: -1 }`.

### 3.7 Optional AI Chat Conversations (`chat_conversations`)
- **Fields:** `userId` (nullable ref → user), `messages` (bounded array of `{ role, content, createdAt }`), `createdAt`, `updatedAt`.
- **Indexes:** `{ userId: 1, updatedAt: -1 }`.

---

## 4. Relationship Summary

```text
Better Auth user (1) ──── (1) user_profiles
Better Auth user (1) ──── (0..*) donation_requests  [as requesterId]
Better Auth user (1) ──── (0..*) donation_requests  [as donorId, optional]
Better Auth user (1) ──── (0..*) fundings
fundings (1) ──────────── (1) payment_transactions
Better Auth user (1) ──── (0..*) chat_conversations [optional]
```

---

## 5. Implemented vs. Proposed

| Item | Status |
| --- | --- |
| MongoDB Atlas connection & serverless reuse (`src/config/database.ts`) | **Implemented** |
| Environment validation (`src/config/env.ts` with `zod`) | **Implemented** |
| Health & DB readiness endpoints (`/api/health`, `/api/health/db`) | **Implemented** |
| Better Auth user `role` & `status` fields, RBAC middleware & scripts | **Implemented** |
| All remaining domain collections (`user_profiles`, `donation_requests`, etc.) | **Proposed (future stages)** |
