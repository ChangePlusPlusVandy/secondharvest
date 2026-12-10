import type { AuthErrorCode, SignInCredentials } from "@/features/auth/types";

export interface CredentialValidationResult {
  ok: boolean;
  email?: string;
  password?: string;
  fieldErrors?: {
    email?: string;
    password?: string;
  };
}

const BASIC_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignInCredentials(input: Partial<SignInCredentials>): CredentialValidationResult {
  const email = (input.email ?? "").trim().toLowerCase();
  const password = input.password ?? "";
  const fieldErrors: { email?: string; password?: string } = {};

  if (!email) {
    fieldErrors.email = "Enter your staff email address.";
  } else if (!BASIC_EMAIL_PATTERN.test(email)) {
    fieldErrors.email = "Enter a valid email address.";
  }

  if (!password) {
    fieldErrors.password = "Enter your password.";
  } else if (password.length < 8) {
    fieldErrors.password = "Password must be at least 8 characters.";
  }

  if (fieldErrors.email || fieldErrors.password) {
    return { ok: false, fieldErrors };
  }

  return { ok: true, email, password };
}

export function getAuthErrorMessage(code: AuthErrorCode): string {
  switch (code) {
    case "invalid_credentials":
      return "Email or password did not match an approved staff account.";
    case "session_expired":
      return "Your session expired. Sign in again to continue.";
    case "no_staff_membership":
      return "Your account is not provisioned for the SOP library. Contact an administrator.";
    case "membership_revoked":
      return "Your library access has been revoked. Contact an administrator if this is unexpected.";
    case "auth_not_configured":
      return "Staff authentication is not connected to Supabase yet (pending issues #3 and #4).";
  }
}
