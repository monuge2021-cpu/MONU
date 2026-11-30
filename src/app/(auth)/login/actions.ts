"use server";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function signInToWorkspace(
  email: string,
  password: string,
): Promise<string | null> {
  if (typeof email !== "string" || !email || typeof password !== "string" || !password) {
    return "Enter your email address and password.";
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (isAuthRetryableFetchError(error) || (error?.status ?? 0) >= 500) {
    return "The sign-in service is temporarily unavailable. Please try again.";
  }

  return error?.message ?? null;
}
