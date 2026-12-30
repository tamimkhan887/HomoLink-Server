import {
  USER_ROLES,
  type UserRole,
} from "./authorization.constants";

export const PERMISSIONS = {
  DASHBOARD_ACCESS: "dashboard:access",
  ADMIN_ACCESS: "admin:access",
  VOLUNTEER_ACCESS: "volunteer:access",
  DONOR_ACCESS: "donor:access",
  STAFF_ACCESS: "staff:access",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  [USER_ROLES.ADMIN]: [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.ADMIN_ACCESS,
    PERMISSIONS.STAFF_ACCESS,
  ],
  [USER_ROLES.VOLUNTEER]: [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.VOLUNTEER_ACCESS,
    PERMISSIONS.STAFF_ACCESS,
  ],
  [USER_ROLES.DONOR]: [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.DONOR_ACCESS,
  ],
};

export function getPermissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function roleHasPermission(
  role: UserRole,
  permission: Permission
): boolean {
  return getPermissionsForRole(role).includes(permission);
}

/**
 * Reusable object-level ownership helper for future resource modules.
 * Grants access only to the resource owner or an administrator.
 */
export function isOwnerOrAdmin(
  resourceOwnerId: string,
  authenticatedUserId: string,
  role: UserRole
): boolean {
  if (role === USER_ROLES.ADMIN) {
    return true;
  }
  return (
    resourceOwnerId.length > 0 &&
    authenticatedUserId.length > 0 &&
    resourceOwnerId === authenticatedUserId
  );
}
