"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ArrowRight, Loader2 } from "lucide-react";
import {
  WorkspaceAuthInput,
  WorkspaceAuthShell,
} from "@/components/auth/workspace-auth-shell";

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const supabase = createClient();

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    setSuccess(true);
    setLoading(false);
  };

  if (success) {
    return (
      <WorkspaceAuthShell mode="confirmation">
        <p className="rounded-xl border border-border bg-background p-4 text-sm leading-6 text-muted-foreground">
          We&apos;ve sent a confirmation link to{" "}
          <span className="font-semibold break-all text-foreground">{email}</span>.
          Open it to verify your account.
        </p>
        <Link
          href="/login"
          className={buttonVariants({
            variant: "outline",
            className: "mt-5 h-12 w-full rounded-xl text-base",
          })}
        >
          Back to sign in
        </Link>
      </WorkspaceAuthShell>
    );
  }

  return (
    <WorkspaceAuthShell mode="signup">
      <form onSubmit={handleSignup} className="space-y-3 sm:space-y-4">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm leading-6 text-red-700 dark:text-red-300"
          >
            {error}
          </p>
        )}

        <div className="grid gap-2">
          <Label htmlFor="fullName">Full name</Label>
          <WorkspaceAuthInput
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            placeholder="Your full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="email">Email address</Label>
          <WorkspaceAuthInput
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="password">Password</Label>
          <WorkspaceAuthInput
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            aria-describedby="signup-password-hint"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <p id="signup-password-hint" className="text-sm text-muted-foreground">
            Use at least 6 characters.
          </p>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <WorkspaceAuthInput
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="h-12 w-full gap-2 rounded-xl text-base font-semibold hover:bg-primary/90"
        >
          {loading ? (
            <>
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              Creating account…
            </>
          ) : (
            <>
              Create account
              <ArrowRight aria-hidden="true" className="size-4" />
            </>
          )}
        </Button>
      </form>
    </WorkspaceAuthShell>
  );
}
