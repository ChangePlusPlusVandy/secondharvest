import Link from "next/link";
import { getAuthErrorMessage } from "@/features/auth/validation";
import { signInAction } from "@/app/login/actions";

type SearchParams = {
  reason?: string | string[];
  error?: string | string[];
};

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const reason = firstValue(params.reason).trim();
  const error = firstValue(params.error).trim();

  const bannerMessage =
    error ||
    (reason === "expired"
      ? getAuthErrorMessage("session_expired")
      : reason === "no-access"
        ? getAuthErrorMessage("no_staff_membership")
        : "");

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Staff access</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Sign in to SOP library</h1>
        <p className="mt-3 text-base leading-6 text-slate-600">
          Use your approved Second Harvest staff email and password.
        </p>
      </div>

      {bannerMessage && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          {bannerMessage}
        </div>
      )}

      <form action={signInAction} className="space-y-5 rounded-lg border border-slate-200 bg-white p-6">
        <div>
          <label htmlFor="email" className="mb-2 block text-sm font-semibold">
            Staff email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="name@secondharvest.org"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-2 block text-sm font-semibold">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            minLength={8}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base"
          />
        </div>

        <button
          type="submit"
          className="w-full rounded-md bg-emerald-900 px-5 py-2.5 font-semibold text-white hover:bg-emerald-800"
        >
          Sign in
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Exploring the public sample preview?{" "}
        <Link href="/library" className="font-medium text-emerald-900 underline underline-offset-4">
          Return to sample library
        </Link>
      </p>
    </div>
  );
}
