import type { StaffRole, StaffSession } from "@/features/auth/types";

export class AuthorizationError extends Error {
  readonly code: "unauthenticated" | "forbidden";

  constructor(code: "unauthenticated" | "forbidden", message: string) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
  }
}

export function isActiveStaffSession(session: StaffSession | null): session is StaffSession {
  return session !== null && session.status === "active";
}

export function canAccessDepartment(session: StaffSession | null, departmentId: string): boolean {
  if (!isActiveStaffSession(session)) {
    return false;
  }
  if (session.role === "admin") {
    return true;
  }
  const normalized = departmentId.trim().toLowerCase();
  return session.departmentIds.some((id) => id.trim().toLowerCase() === normalized);
}

export function assertCanAccessDepartment(session: StaffSession | null, departmentId: string): void {
  if (!session) {
    throw new AuthorizationError("unauthenticated", "Authentication is required to access library records.");
  }
  if (!canAccessDepartment(session, departmentId)) {
    throw new AuthorizationError("forbidden", "You do not have permission to access this department.");
  }
}

export function canReadLibrary(session: StaffSession | null, departmentId?: string): boolean {
  if (!isActiveStaffSession(session)) {
    return false;
  }
  if (!departmentId) {
    return true;
  }
  return canAccessDepartment(session, departmentId);
}

export function canEditEntry(session: StaffSession | null, departmentId: string): boolean {
  if (!isActiveStaffSession(session)) {
    return false;
  }
  if (session.role === "admin") {
    return true;
  }
  if (session.role === "editor") {
    return canAccessDepartment(session, departmentId);
  }
  return false;
}

export function canManageRoles(session: StaffSession | null): boolean {
  return isActiveStaffSession(session) && session.role === "admin";
}

/**
 * Prevents privilege escalation and accidental admin self-lockout.
 * Non-admins may never change any role (including their own).
 * Admins may change other users' roles, but cannot demote themselves here.
 */
export function canChangeUserRole(
  actor: StaffSession | null,
  targetUserId: string,
  nextRole: StaffRole,
): boolean {
  if (!canManageRoles(actor) || !actor) {
    return false;
  }
  if (actor.userId === targetUserId && nextRole !== "admin") {
    return false;
  }
  return true;
}
