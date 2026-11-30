import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { MessageSquare } from "lucide-react";
import { Input } from "@/components/ui/input";

const titles = {
  login: "Sign in to your workspace",
  signup: "Create your workspace account",
  confirmation: "Check your email",
};

type WorkspaceAuthShellProps = {
  mode: keyof typeof titles;
  children: ReactNode;
};

export function WorkspaceAuthShell({ mode, children }: WorkspaceAuthShellProps) {
  const isLogin = mode === "login";

  return (
    <main className="grid min-h-svh place-items-center bg-background p-4 sm:p-8">
      <div className="grid w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-xl shadow-slate-950/8 lg:max-w-[68rem] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] dark:shadow-black/25">
        <aside className="hidden flex-col justify-center gap-7 bg-linear-to-br from-[#082723] to-[#0b3931] p-8 text-[#f3fff9] lg:flex xl:p-10">
          <WorkspaceBrand />

          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#569586] bg-[#103b32]">
            <Image
              src="/auth/workspace-hero.png"
              alt=""
              fill
              sizes="(min-width: 1024px) 450px, 0px"
              className="object-cover object-right"
            />
          </div>

          <div>
            <p className="max-w-[22rem] text-[1.75rem] leading-[1.18] font-semibold tracking-tight text-balance">
              Manage customer conversations in one place.
            </p>
            <p className="mt-3 max-w-sm text-sm leading-6 text-[#c6e7db]">
              Connect WhatsApp, organise contacts, and automate follow-ups with
              your team.
            </p>
          </div>
        </aside>

        <section
          aria-labelledby="workspace-auth-title"
          className="flex min-w-0 items-center px-5 py-6 text-card-foreground sm:px-9 sm:py-11 lg:px-12"
        >
          <div className="mx-auto w-full max-w-sm">
            <div className="mb-6 sm:mb-8 lg:hidden">
              <WorkspaceBrand />
            </div>

            <h1
              id="workspace-auth-title"
              className="mb-6 text-[1.875rem] leading-[1.15] font-bold tracking-tight text-balance sm:mb-7 sm:text-4xl"
            >
              {titles[mode]}
            </h1>

            {children}

            {mode !== "confirmation" && (
              <p className="mt-5 border-t border-border pt-4 text-center text-sm leading-6 text-muted-foreground sm:mt-7 sm:pt-5">
                {isLogin ? "New to the workspace?" : "Already have an account?"}{" "}
                <Link
                  href={isLogin ? "/signup" : "/login"}
                  className="inline-block font-semibold text-primary underline decoration-current/50 underline-offset-4 hover:decoration-current dark:text-secondary"
                >
                  {isLogin ? "Create an account" : "Sign in"}
                </Link>
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function WorkspaceBrand() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#d4f8e8] text-[#064e46]">
        <MessageSquare aria-hidden="true" className="size-5" />
      </span>
      <span>
        <span className="block text-sm font-semibold">WhatsApp Business</span>
        <span className="mt-0.5 block text-xs text-muted-foreground lg:text-[#c6e7db]">
          Customer workspace
        </span>
      </span>
    </div>
  );
}

export function WorkspaceAuthInput(
  props: Omit<ComponentProps<typeof Input>, "className">,
) {
  return (
    <Input
      {...props}
      className="h-12 rounded-xl border-[#8495a8] bg-background px-3.5 text-foreground md:text-base dark:border-[#708399] dark:bg-background"
    />
  );
}
