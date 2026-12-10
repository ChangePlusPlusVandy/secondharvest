import { describe, expect, it } from "vitest";
import {
  AuthorizationError,
  assertCanAccessDepartment,
  canAccessDepartment,
  canChangeUserRole,
  canEditEntry,
  canManageRoles,
  canReadLibrary,
} from "@/features/auth/permissions";
import type { StaffSession } from "@/features/auth/types";
import { getAuthErrorMessage, validateSignInCredentials } from "@/features/auth/validation";

const readerSession: StaffSession = {
  userId: "user-reader",
  email: "reader@secondharvest.org",
  role: "reader",
  departmentIds: ["operations"],
  status: "active",
};

const editorSession: StaffSession = {
  userId: "user-editor",
  email: "editor@secondharvest.org",
  role: "editor",
  departmentIds: ["operations", "people"],
  status: "active",
};

const adminSession: StaffSession = {
  userId: "user-admin",
  email: "admin@secondharvest.org",
  role: "admin",
  departmentIds: [],
  status: "active",
};

const revokedSession: StaffSession = {
  ...editorSession,
  userId: "user-revoked",
  status: "revoked",
};

describe("sign-in credential validation", () => {
  it("normalizes valid staff email and accepts valid passwords", () => {
    expect(
      validateSignInCredentials({
        email: "  Staff.User@SecondHarvest.org ",
        password: "correct-horse-battery",
      }),
    ).toEqual({
      ok: true,
      email: "staff.user@secondharvest.org",
      password: "correct-horse-battery",
    });
  });

  it("rejects missing or malformed email and short passwords", () => {
    expect(validateSignInCredentials({ email: "not-an-email", password: "short" })).toEqual({
      ok: false,
      fieldErrors: {
        email: "Enter a valid email address.",
        password: "Password must be at least 8 characters.",
      },
    });
  });

  it("provides user-facing recovery messages for auth error codes", () => {
    expect(getAuthErrorMessage("session_expired")).toContain("expired");
    expect(getAuthErrorMessage("no_staff_membership")).toContain("not provisioned");
    expect(getAuthErrorMessage("auth_not_configured")).toContain("#3");
  });
});

describe("library permission matrix", () => {
  it("denies unauthenticated and revoked sessions for all actions", () => {
    for (const session of [null, revokedSession]) {
      expect(canReadLibrary(session)).toBe(false);
      expect(canReadLibrary(session, "operations")).toBe(false);
      expect(canEditEntry(session, "operations")).toBe(false);
      expect(canManageRoles(session)).toBe(false);
      expect(canChangeUserRole(session, "user-reader", "admin")).toBe(false);
    }
  });

  it("allows readers to read permitted departments only and blocks edits", () => {
    expect(canReadLibrary(readerSession, "operations")).toBe(true);
    expect(canReadLibrary(readerSession, "PEOPLE")).toBe(false);
    expect(canEditEntry(readerSession, "operations")).toBe(false);
    expect(canManageRoles(readerSession)).toBe(false);
  });

  it("allows editors to edit permitted departments only and blocks role management", () => {
    expect(canEditEntry(editorSession, "operations")).toBe(true);
    expect(canEditEntry(editorSession, "people")).toBe(true);
    expect(canEditEntry(editorSession, "finance")).toBe(false);
    expect(canManageRoles(editorSession)).toBe(false);
  });

  it("allows admins across all departments and protects against privilege escalation", () => {
    expect(canAccessDepartment(adminSession, "finance")).toBe(true);
    expect(canEditEntry(adminSession, "finance")).toBe(true);
    expect(canManageRoles(adminSession)).toBe(true);

    // Non-admins cannot elevate themselves or anyone else.
    expect(canChangeUserRole(readerSession, readerSession.userId, "admin")).toBe(false);
    expect(canChangeUserRole(editorSession, editorSession.userId, "admin")).toBe(false);
    expect(canChangeUserRole(editorSession, readerSession.userId, "editor")).toBe(false);

    // Admins can change other users' roles, but cannot demote themselves through this helper.
    expect(canChangeUserRole(adminSession, readerSession.userId, "editor")).toBe(true);
    expect(canChangeUserRole(adminSession, adminSession.userId, "reader")).toBe(false);
  });

  it("throws typed AuthorizationError for unauthenticated and forbidden department checks", () => {
    expect(() => assertCanAccessDepartment(null, "operations")).toThrow(AuthorizationError);
    expect(() => assertCanAccessDepartment(readerSession, "finance")).toThrow(AuthorizationError);
    expect(() => assertCanAccessDepartment(readerSession, "operations")).not.toThrow();
  });
});
