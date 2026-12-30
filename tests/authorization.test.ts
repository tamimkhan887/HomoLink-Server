import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NextFunction, Request, Response } from "express";
import { backfillUserAuthorization } from "../scripts/backfill-user-authorization";
import {
  isUserRole,
  isUserStatus,
  USER_ROLES,
  USER_STATUSES,
} from "../src/modules/authorization/authorization.constants";
import {
  createRequireActiveUser,
  requireAdmin,
  requireDonor,
  requireRoles,
  requireVolunteer,
} from "../src/modules/authorization/authorization.middleware";
import { getAuthorizationContext } from "../src/modules/authorization/authorization.service";
import type { StoredUserAuthFields } from "../src/modules/authorization/authorization.types";
import { AppError } from "../src/utils/appError";

function createMockResponse() {
  let statusCode = 200;
  let body: unknown = undefined;

  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
  };
}

function createReqWithAuth(userId?: string): Request {
  if (!userId) {
    return {} as Request;
  }
  return {
    auth: {
      user: { id: userId },
      session: { id: "sess-1" },
    },
  } as unknown as Request;
}

describe("Authorization constants", () => {
  it("validates allowed roles and rejects unknown values", () => {
    assert.equal(isUserRole("donor"), true);
    assert.equal(isUserRole("volunteer"), true);
    assert.equal(isUserRole("admin"), true);
    assert.equal(isUserRole("superadmin"), false);
    assert.equal(isUserRole(undefined), false);
    assert.equal(isUserRole(123), false);
  });

  it("validates allowed statuses and rejects unknown values", () => {
    assert.equal(isUserStatus("active"), true);
    assert.equal(isUserStatus("blocked"), true);
    assert.equal(isUserStatus("pending"), false);
    assert.equal(isUserStatus(null), false);
  });
});

describe("getAuthorizationContext", () => {
  it("returns validated context for an active user", async () => {
    const ctx = await getAuthorizationContext("u1", async () => ({
      _id: "u1",
      role: USER_ROLES.DONOR,
      status: USER_STATUSES.ACTIVE,
    }));
    assert.deepEqual(ctx, {
      userId: "u1",
      role: "donor",
      status: "active",
    });
  });

  it("returns null for deleted user", async () => {
    const ctx = await getAuthorizationContext("deleted-id", async () => null);
    assert.equal(ctx, null);
  });

  it("fails closed (403) for invalid stored role", async () => {
    await assert.rejects(
      () =>
        getAuthorizationContext("u2", async () => ({
          _id: "u2",
          role: "owner",
          status: USER_STATUSES.ACTIVE,
        })),
      (err: unknown) => err instanceof AppError && err.statusCode === 403
    );
  });

  it("fails closed (403) for missing stored status", async () => {
    await assert.rejects(
      () =>
        getAuthorizationContext("u3", async () => ({
          _id: "u3",
          role: USER_ROLES.DONOR,
        })),
      (err: unknown) => err instanceof AppError && err.statusCode === 403
    );
  });

  it("surfaces 503 when database lookup fails", async () => {
    await assert.rejects(
      () =>
        getAuthorizationContext("u4", async () => {
          throw new Error("Connection lost");
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 503
    );
  });
});

function invokeAsyncMiddleware(
  middleware: ReturnType<typeof createRequireActiveUser>,
  req: Request
): Promise<{ status: number; body: Record<string, unknown>; nextCalled: boolean; error: unknown }> {
  return new Promise((resolve) => {
    let statusCode = 200;
    let settled = false;
    const done = (result: { status: number; body: Record<string, unknown>; nextCalled: boolean; error: unknown }) => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };

    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: unknown) {
        done({
          status: statusCode,
          body: (payload ?? {}) as Record<string, unknown>,
          nextCalled: false,
          error: undefined,
        });
        return res;
      },
    } as unknown as Response;

    middleware(req, res, ((err?: unknown) => {
      done({
        status: statusCode,
        body: {},
        nextCalled: err === undefined,
        error: err,
      });
    }) as NextFunction);
  });
}

describe("requireActiveUser middleware", () => {
  it("returns 401 when req.auth is missing", async () => {
    const middleware = createRequireActiveUser(async () => null);
    const result = await invokeAsyncMiddleware(middleware, createReqWithAuth());

    assert.equal(result.status, 401);
    assert.equal(result.nextCalled, false);
  });

  it("returns 401 when authenticated user was deleted", async () => {
    const middleware = createRequireActiveUser(async () => null);
    const result = await invokeAsyncMiddleware(
      middleware,
      createReqWithAuth("deleted-user")
    );

    assert.equal(result.status, 401);
    assert.equal(result.nextCalled, false);
  });

  for (const role of [USER_ROLES.DONOR, USER_ROLES.VOLUNTEER, USER_ROLES.ADMIN]) {
    it(`returns 403 when ${role} account is blocked`, async () => {
      const middleware = createRequireActiveUser(async () => ({
        _id: "u-blocked",
        role,
        status: USER_STATUSES.BLOCKED,
      }));
      const result = await invokeAsyncMiddleware(
        middleware,
        createReqWithAuth("u-blocked")
      );

      assert.equal(result.status, 403);
      assert.equal(result.nextCalled, false);
    });
  }

  it("immediately enforces blocking and demotion on subsequent requests", async () => {
    let record: StoredUserAuthFields = {
      _id: "u-dyn",
      role: USER_ROLES.ADMIN,
      status: USER_STATUSES.ACTIVE,
    };
    const middleware = createRequireActiveUser(async () => record);

    // 1. Active admin succeeds
    const req1 = createReqWithAuth("u-dyn");
    const res1 = await invokeAsyncMiddleware(middleware, req1);
    assert.equal(res1.nextCalled, true);
    assert.equal(req1.authorization?.role, "admin");

    // 2. Demote to donor -> requireAdmin denies
    record = { ...record, role: USER_ROLES.DONOR };
    const req2 = createReqWithAuth("u-dyn");
    const res2 = await invokeAsyncMiddleware(middleware, req2);
    assert.equal(res2.nextCalled, true);
    const mock2 = createMockResponse();
    let adminNext = false;
    requireAdmin(req2, mock2.res, (() => {
      adminNext = true;
    }) as NextFunction);
    assert.equal(adminNext, false);
    assert.equal(mock2.getStatus(), 403);

    // 3. Block account -> requireActiveUser denies immediately
    record = { ...record, status: USER_STATUSES.BLOCKED };
    const req3 = createReqWithAuth("u-dyn");
    const res3 = await invokeAsyncMiddleware(middleware, req3);
    assert.equal(res3.nextCalled, false);
    assert.equal(res3.status, 403);
  });

  it("forwards 503 AppError to Express error handler on DB outage", async () => {
    const middleware = createRequireActiveUser(async () => {
      throw new Error("DB unreachable");
    });
    const res = await invokeAsyncMiddleware(
      middleware,
      createReqWithAuth("u-err")
    );

    assert.equal(res.error instanceof AppError, true);
    assert.equal((res.error as AppError).statusCode, 503);
  });
});

describe("requireRoles matrix", () => {
  const runGuard = (
    guard: ReturnType<typeof requireRoles>,
    role: "donor" | "volunteer" | "admin",
    status: "active" | "blocked" = "active"
  ) => {
    const req = {
      authorization: { userId: "u1", role, status },
    } as Request;
    const { res, getStatus } = createMockResponse();
    let nextCalled = false;
    guard(req, res, (() => {
      nextCalled = true;
    }) as NextFunction);
    return { nextCalled, status: getStatus() };
  };

  it("enforces donor-only, volunteer-only, admin-only, and staff checks", () => {
    assert.equal(runGuard(requireDonor, "donor").nextCalled, true);
    assert.equal(runGuard(requireDonor, "volunteer").status, 403);
    assert.equal(runGuard(requireDonor, "admin").status, 403);

    assert.equal(runGuard(requireVolunteer, "volunteer").nextCalled, true);
    assert.equal(runGuard(requireVolunteer, "donor").status, 403);

    assert.equal(runGuard(requireAdmin, "admin").nextCalled, true);
    assert.equal(runGuard(requireAdmin, "donor").status, 403);
    assert.equal(runGuard(requireAdmin, "volunteer").status, 403);

    const staffGuard = requireRoles(USER_ROLES.VOLUNTEER, USER_ROLES.ADMIN);
    assert.equal(runGuard(staffGuard, "volunteer").nextCalled, true);
    assert.equal(runGuard(staffGuard, "admin").nextCalled, true);
    assert.equal(runGuard(staffGuard, "donor").status, 403);
  });

  it("fails closed (403) on empty role list", () => {
    const emptyGuard = requireRoles();
    const result = runGuard(emptyGuard, "admin");
    assert.equal(result.nextCalled, false);
    assert.equal(result.status, 403);
  });

  it("returns 401 when req.authorization is missing", () => {
    const req = {} as Request;
    const { res, getStatus } = createMockResponse();
    let nextCalled = false;
    requireAdmin(req, res, (() => {
      nextCalled = true;
    }) as NextFunction);
    assert.equal(nextCalled, false);
    assert.equal(getStatus(), 401);
  });
});

describe("backfillUserAuthorization migration", () => {
  it("is idempotent, preserves valid values, and reports invalid ones", async () => {
    const docs: Array<{ _id: string; role?: unknown; status?: unknown }> = [
      { _id: "1" },
      { _id: "2", role: "admin", status: "active" },
      { _id: "3", role: "volunteer", status: "blocked" },
      { _id: "4", role: "bad-role", status: "bad-status" },
    ];

    const collection = {
      find: () => ({ toArray: async () => docs }),
      updateOne: async (
        filter: { _id: unknown },
        update: { $set: Record<string, string> }
      ) => {
        const target = docs.find((d) => d._id === filter._id);
        if (target) {
          Object.assign(target, update.$set);
        }
      },
    };

    const first = await backfillUserAuthorization(collection);
    assert.equal(first.updated, 1);
    assert.equal(first.invalidRoles, 1);
    assert.equal(first.invalidStatuses, 1);
    assert.equal(docs[0]?.role, "donor");
    assert.equal(docs[0]?.status, "active");
    assert.equal(docs[1]?.role, "admin");
    assert.equal(docs[2]?.status, "blocked");

    const second = await backfillUserAuthorization(collection);
    assert.equal(second.updated, 0);
    assert.equal(second.skipped, 4);
  });
});
