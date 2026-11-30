"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signInToWorkspace } from "./actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ArrowRight, Loader2 } from "lucide-react";
import {
  WorkspaceAuthInput,
  WorkspaceAuthShell,
} from "@/components/auth/workspace-auth-shell";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const message = await signInToWorkspace(email, password);

      if (message) {
        setError(message);
        setLoading(false);
        return;
      }

      router.push("/dashboard");
    } catch {
      setError("Could not complete sign-in. Please try again.");
      setLoading(false);
    }
  };

  return (
    <WorkspaceAuthShell mode="login">
      <form onSubmit={handleLogin} className="space-y-5">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm leading-6 text-red-700 dark:text-red-300"
          >
            {error}
          </p>
        )}

        <div className="grid gap-2">
          <Label htmlFor="email">Email address</Label>
          <WorkspaceAuthInput
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="grid gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-primary underline decoration-current/50 underline-offset-4 hover:decoration-current dark:text-secondary"
            >
              Forgot password?
            </Link>
          </div>
          <WorkspaceAuthInput
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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
              Signing in…
            </>
          ) : (
            <>
              Sign in
              <ArrowRight aria-hidden="true" className="size-4" />
            </>
          )}
        </Button>
      </form>
    </WorkspaceAuthShell>
  );
}
