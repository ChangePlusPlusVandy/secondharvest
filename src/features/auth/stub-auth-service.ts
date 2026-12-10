import "server-only";
import type { AuthService, SignInCredentials, SignInResult, StaffSession } from "@/features/auth/types";
import { getAuthErrorMessage, validateSignInCredentials } from "@/features/auth/validation";

/**
 * Placeholder auth adapter used until Supabase (#3) and the staff membership
 * schema (#4) are provisioned. Never grants fake access.
 */
export const stubAuthService: AuthService = {
  async getCurrentSession(): Promise<StaffSession | null> {
    return null;
  },

  async signInWithPassword(credentials: SignInCredentials): Promise<SignInResult> {
    const validated = validateSignInCredentials(credentials);
    if (!validated.ok) {
      return {
        ok: false,
        code: "invalid_credentials",
        message: validated.fieldErrors?.email ?? validated.fieldErrors?.password ?? getAuthErrorMessage("invalid_credentials"),
      };
    }

    return {
      ok: false,
      code: "auth_not_configured",
      message: getAuthErrorMessage("auth_not_configured"),
    };
  },

  async signOut(): Promise<void> {
    // No-op until Supabase session cookies are wired in #5 after #3/#4.
  },
};

export const authService: AuthService = stubAuthService;
