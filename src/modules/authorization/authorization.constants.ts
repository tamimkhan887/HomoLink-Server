export const USER_ROLES = {
  DONOR: "donor",
  VOLUNTEER: "volunteer",
  ADMIN: "admin",
} as const;

export const USER_STATUSES = {
  ACTIVE: "active",
  BLOCKED: "blocked",
} as const;

export const USER_ROLE_VALUES = [
  USER_ROLES.DONOR,
  USER_ROLES.VOLUNTEER,
  USER_ROLES.ADMIN,
] as const;

export const USER_STATUS_VALUES = [
  USER_STATUSES.ACTIVE,
  USER_STATUSES.BLOCKED,
] as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];
export type UserStatus = (typeof USER_STATUSES)[keyof typeof USER_STATUSES];

export function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    (USER_ROLE_VALUES as readonly string[]).includes(value)
  );
}

export function isUserStatus(value: unknown): value is UserStatus {
  return (
    typeof value === "string" &&
    (USER_STATUS_VALUES as readonly string[]).includes(value)
  );
}
