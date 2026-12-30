import type { UserRole, UserStatus } from "./authorization.constants";

export interface AuthorizationContext {
  userId: string;
  role: UserRole;
  status: UserStatus;
}

export interface StoredUserAuthFields {
  _id: unknown;
  role?: unknown;
  status?: unknown;
}

export type UserAuthLookup = (
  userId: string
) => Promise<StoredUserAuthFields | null>;

declare module "express-serve-static-core" {
  interface Request {
    authorization?: AuthorizationContext;
  }
}
