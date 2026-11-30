import type { Metadata } from 'next'
import { ShieldCheck } from 'lucide-react'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from '@/lib/owner-session'
import { ThemeToggle } from '@/components/theme/theme-toggle'

export const metadata: Metadata = {
  title: 'Owner console',
  robots: { index: false, follow: false, nocache: true },
}

/** Separate shell for platform reporting; it never reuses the customer CRM sidebar. */
export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/owner/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('user_id', user.id).maybeSingle()
  if (profile?.role !== 'owner' && profile?.role !== 'admin') redirect('/dashboard')
  const cookieStore = await cookies()
  if (!verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, user.id)) redirect('/owner/login')

  return (
    <div className="owner-shell min-h-screen bg-background text-foreground">
      <header className="app-header border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3"><div className="flex size-10 items-center justify-center rounded-xl bg-primary shadow-sm shadow-primary/25"><ShieldCheck className="size-5 text-primary-foreground" /></div><div><p className="text-sm font-semibold text-foreground">Owner console</p><p className="text-xs text-muted-foreground">Platform reporting and client oversight</p></div></div>
          <div className="flex items-center gap-2"><ThemeToggle /><div className="hidden rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary sm:block">Owner-only area</div></div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
    </div>
  )
}
