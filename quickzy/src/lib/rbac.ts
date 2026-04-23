/**
 * FRESHIBY Role-Based Access Control (RBAC) Utilities
 *
 * Centralised role hierarchy and permission checks for the 5-role platform.
 * Import these helpers instead of writing inline `role === "admin"` checks.
 */

// ── Canonical role enum ──────────────────────────────────────────────
export const ROLES = {
  USER: "user",
  DELIVERYBOY: "deliveryboy",
  ADMIN: "admin",
  MODERATOR: "moderator",
  SUPERADMIN: "superadmin",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ALL_ROLES: readonly Role[] = [
  ROLES.USER,
  ROLES.DELIVERYBOY,
  ROLES.ADMIN,
  ROLES.MODERATOR,
  ROLES.SUPERADMIN,
] as const;

// ── Role hierarchy (higher number = more authority) ──────────────────
const ROLE_LEVEL: Record<Role, number> = {
  [ROLES.USER]: 0,
  [ROLES.DELIVERYBOY]: 1,
  [ROLES.ADMIN]: 2,
  [ROLES.MODERATOR]: 3,
  [ROLES.SUPERADMIN]: 4,
};

// ── Super Admin email — auto-assigned on login ──────────────────────
export const SUPERADMIN_EMAIL = "ag2631897@gmail.com";

// ── Normalise legacy role strings (e.g. "deliveryBoy" → "deliveryboy") ──
export function normalizeRole(role: unknown): Role {
  if (role === "deliveryBoy") return ROLES.DELIVERYBOY;
  if (typeof role === "string" && ALL_ROLES.includes(role as Role)) {
    return role as Role;
  }
  return ROLES.USER;
}

// ── Check helpers ────────────────────────────────────────────────────

/** Returns true if `role` is admin OR superadmin. */
export function isAdminOrAbove(role: unknown): boolean {
  const r = normalizeRole(role);
  return r === ROLES.ADMIN || r === ROLES.SUPERADMIN;
}

/** Returns true if `role` is moderator OR superadmin. */
export function isModeratorOrAbove(role: unknown): boolean {
  const r = normalizeRole(role);
  return r === ROLES.MODERATOR || r === ROLES.SUPERADMIN;
}

/** Returns true if `role` is superadmin. */
export function isSuperAdmin(role: unknown): boolean {
  return normalizeRole(role) === ROLES.SUPERADMIN;
}

/** Returns true if `role` is in the provided allowed list. */
export function hasRole(role: unknown, allowed: readonly Role[]): boolean {
  return allowed.includes(normalizeRole(role));
}

/** Returns true if `role` meets or exceeds the given minimum authority level. */
export function hasMinimumRole(role: unknown, minimumRole: Role): boolean {
  return ROLE_LEVEL[normalizeRole(role)] >= ROLE_LEVEL[minimumRole];
}

// ── Roles that users can self-select during onboarding ──────────────
export const SELF_ASSIGNABLE_ROLES: readonly Role[] = [
  ROLES.USER,
  ROLES.DELIVERYBOY,
  ROLES.ADMIN,
  ROLES.MODERATOR,
] as const;
