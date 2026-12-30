# HemoLink — Blood Donation Application (Server)

Modular backend API for the **HemoLink** Blood Donation Application built with **Express.js**, **TypeScript**, and **MongoDB (Mongoose)**, structured for both local development and **Vercel serverless** deployment.

## Technology Stack

- **Runtime & Framework:** Node.js, Express.js (v5)
- **Language:** TypeScript (strict mode)
- **Database:** MongoDB with Mongoose (serverless connection reuse)
- **Logging:** `morgan`
- **Tooling:** `tsx`, ESLint (`typescript-eslint`)
- **Deployment Target:** Vercel Serverless Functions

## Project Structure

```text
blood-donation-server/
├── api/
│   └── index.ts          # Vercel serverless entry point
├── docs/
│   └── architecture.md   # Architecture & conventions documentation
├── src/
│   ├── app.ts            # Single Express application setup
│   ├── server.ts         # Local development/production HTTP server entry
│   ├── config/           # Environment, CORS, and MongoDB connection setup
│   ├── modules/          # Feature modules (auth, users, donations, funding, search, chatbot, statistics)
│   ├── middlewares/      # 404 and centralized error handlers
│   ├── services/         # Shared external/integration services
│   ├── utils/            # AppError and async error wrapper
│   ├── types/            # Shared TypeScript API response types
│   └── constants/        # Shared backend constants
├── tests/                # Future automated tests
├── .env.example          # Environment variable placeholders
├── .gitignore
├── eslint.config.mjs
├── package.json
├── tsconfig.json
└── vercel.json
```

## Local Setup

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env` and set the required values:

   ```bash
   cp .env.example .env
   ```

   `MONGODB_URI` is optional for verifying `GET /api/health` locally.

3. **Run in development mode:**

   ```bash
   npm run dev
   ```

4. **Verify health endpoint:**

   ```bash
   GET http://localhost:5000/api/health
   ```

   Expected response:

   ```json
   {
     "success": true,
     "message": "Blood Donation API is running"
   }
   ```

## Available Scripts

- `npm run dev` — Start local server with hot reload via `tsx watch`
- `npm run build` — Compile TypeScript to `dist/`
- `npm run start` — Run compiled production server (`dist/src/server.js`)
- `npm run lint` — Run ESLint across TypeScript source files
- `npm run typecheck` — Run strict TypeScript type checking without emitting files

## Documentation

See [`docs/architecture.md`](./docs/architecture.md) for modular design, request lifecycle, database connection reuse, local vs. serverless entry points, environment rules, and error response conventions.
