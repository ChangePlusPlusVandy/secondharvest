export type StaffRole = "reader" | "editor" | "admin";

export type MembershipStatus = "active" | "revoked";

export interface StaffSession {
  userId: string;
  email: string;
  role: StaffRole;
  /** Department IDs the staff member may access; admins may access all departments. */
  departmentIds: readonly string[];
  status: MembershipStatus;
}

export type AuthErrorCode =
  | "invalid_credentials"
  | "session_expired"
  | "no_staff_membership"
  | "membership_revoked"
  | "auth_not_configured";

export type SignInResult =
  | { ok: true; session: StaffSession }
  | { ok: false; code: AuthErrorCode; message: string };

export interface SignInCredentials {
  email: string;
  password: string;
}

/**
 * Request-scoped authentication boundary.
 * A production Supabase adapter must resolve the caller's session per request
 * and never cache per-user identity in a process-wide singleton.
 */
export interface AuthService {
  getCurrentSession(): Promise<StaffSession | null>;
  signInWithPassword(credentials: SignInCredentials): Promise<SignInResult>;
  signOut(): Promise<void>;
}
