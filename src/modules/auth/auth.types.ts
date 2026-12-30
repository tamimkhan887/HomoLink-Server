import type { AuthInstance } from "../../config/auth";

export type AuthSessionResult = Awaited<
  ReturnType<AuthInstance["api"]["getSession"]>
>;

export type ActiveAuthSession = NonNullable<AuthSessionResult>;

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
}

declare module "express-serve-static-core" {
  interface Request {
    auth?: {
      user: ActiveAuthSession["user"];
      session: ActiveAuthSession["session"];
    };
  }
}
