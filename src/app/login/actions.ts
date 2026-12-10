"use server";

import { redirect } from "next/navigation";
import { authService } from "@/features/auth/stub-auth-service";
import { validateSignInCredentials } from "@/features/auth/validation";

export async function signInAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  const validated = validateSignInCredentials({ email, password });
  if (!validated.ok) {
    const message = validated.fieldErrors?.email ?? validated.fieldErrors?.password ?? "Invalid credentials.";
    redirect(`/login?error=${encodeURIComponent(message)}`);
  }

  const result = await authService.signInWithPassword({
    email: validated.email!,
    password: validated.password!,
  });

  if (!result.ok) {
    redirect(`/login?error=${encodeURIComponent(result.message)}`);
  }

  redirect("/library");
}
