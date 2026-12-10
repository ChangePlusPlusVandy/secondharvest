# Staff authentication (#5) and library permissions (#6)

This document records the foundation implemented on `feat/5-6-auth-and-permissions`
and the remaining wiring steps blocked on [#3 (Supabase provisioning)](https://github.com/ChangePlusPlusVandy/secondharvest/issues/3)
and [#4 (database schema and migrations)](https://github.com/ChangePlusPlusVandy/secondharvest/issues/4).

## Authentication method

- **MVP method:** Email + password via Supabase Auth (`@supabase/supabase-js` + `@supabase/ssr`).
- **Membership gate:** An authenticated Supabase user must also have an `active` staff membership row before reading real library records or downloading files. An arbitrary sign-in must never grant library access.
- **Request-scoped identity:** Sessions are resolved per request behind `AuthService` (`src/features/auth/types.ts`). Do not store per-user sessions in a process-wide singleton.

## Permission matrix

| Role | Read published entries (permitted depts) | Create / edit / archive entries (permitted depts) | Access all departments | Provision / change user roles |
| --- | --- | --- | --- | --- |
| Unauthenticated / `revoked` | No | No | No | No |
| `reader` | Yes | No | No | No |
| `editor` | Yes | Yes | No | No |
| `admin` | Yes | Yes | Yes | Yes (cannot self-demote) |

UI visibility is a convenience only. Database RLS policies and private storage bucket policies must enforce these same rules independently when requests bypass the UI.

## What is implemented now (backend-agnostic)

- `src/features/auth/types.ts` — `StaffRole`, `MembershipStatus`, `StaffSession`, and `AuthService` contract.
- `src/features/auth/validation.ts` — email/password validation and normalized error recovery messages.
- `src/features/auth/stub-auth-service.ts` — `server-only` stub that returns `null` sessions and `auth_not_configured` until #3/#4 land.
- `src/features/auth/permissions.ts` — server-side RBAC checks and self-escalation guards.
- `src/app/login/page.tsx` and `src/app/login/actions.ts` — staff sign-in UI with expired-session (`?reason=expired`) and no-access (`?reason=no-access`) banners.
- `tests/auth-permissions.test.ts` — unit coverage for credential validation, role matrix, revoked/unauthenticated denials, and privilege-escalation prevention.

## Remaining wiring checklist (once #3 and #4 merge)

1. Install `@supabase/supabase-js` and `@supabase/ssr`.
2. Replace `stubAuthService` with a request-scoped Supabase Auth adapter using server cookies + Next.js middleware session refresh.
3. Add version-controlled SQL migrations for RLS policies on:
   - staff membership / role table (prevent non-admin `UPDATE`/`INSERT` and self-escalation)
   - library entries and revisions (enforce `active` membership + department scope + role)
   - private storage bucket objects (block public access and guessed object paths; require authorized signed URLs)
4. Protect `/library`, `/library/[id]`, and file download routes when connected to real data (keep sample fixture mode working when env vars are unset).
5. Add integration tests against the development Supabase instance covering reader, editor, admin, unauthorized, and unauthenticated requests.
6. Document local test account setup (without committing credentials).
