'use client'

import { BarChart3, Bot, CheckCircle2, KeyRound, MessageSquare, Radio, Settings2, ShieldCheck, UsersRound, Zap } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

type AccessItem = { label: string; description: string; icon: typeof MessageSquare }

function accessForRole(role: string | null | undefined): AccessItem[] {
  if (role === 'owner' || role === 'admin') {
    return [
      { label: 'Workspace administration', description: 'Manage the workspace and its service controls.', icon: ShieldCheck },
      { label: 'Live Chat and contacts', description: 'View and manage customer conversations and contacts.', icon: MessageSquare },
      { label: 'Campaigns and automation', description: 'Create broadcasts, templates, and automated workflows.', icon: Zap },
      { label: 'API and webhooks', description: 'Manage WhatsApp credentials, integrations, and callback settings.', icon: KeyRound },
      { label: 'AI Assistant', description: 'Configure chatbot providers and automatic replies.', icon: Bot },
      { label: 'Analytics', description: 'Review workspace reporting and pipeline performance.', icon: BarChart3 },
    ]
  }

  return [
    { label: 'Live Chat', description: 'Work with assigned customer conversations.', icon: MessageSquare },
    { label: 'Contacts', description: 'View customer contact information.', icon: UsersRound },
    { label: 'Campaign reporting', description: 'Review campaign and conversation performance.', icon: Radio },
  ]
}

function roleLabel(role: string | null | undefined) {
  if (role === 'owner') return 'Workspace owner'
  if (role === 'admin') return 'Workspace administrator'
  return 'Team member'
}

export function TeamManagement() {
  const { profile, loading } = useAuth()

  if (loading) {
    return <div className="grid gap-4 animate-pulse"><div className="h-30 rounded-2xl bg-muted" /><div className="h-64 rounded-2xl bg-muted" /></div>
  }

  const initial = profile?.full_name?.charAt(0)?.toUpperCase() ?? profile?.email?.charAt(0)?.toUpperCase() ?? 'U'
  const role = roleLabel(profile?.role)
  const access = accessForRole(profile?.role)

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><p className="text-sm font-semibold text-primary">Workspace access</p><h1 className="mt-1 text-2xl font-bold text-foreground">Team Management</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">View the people in this workspace and the access assigned by its administrator.</p></div>
        <div className="inline-flex items-center gap-2 self-start rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary sm:self-auto"><Settings2 className="size-3.5" />Access overview</div>
      </div>

      <section className="app-card overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6"><div><h2 className="font-semibold text-foreground">Team members</h2><p className="mt-1 text-sm text-muted-foreground">Member identity, role, and current workspace access.</p></div><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">1 active member</span></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[42rem] text-left text-sm"><thead className="bg-muted/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3 sm:px-6">Member</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Access</th><th className="px-5 py-3 sm:px-6">Status</th></tr></thead><tbody><tr className="border-t border-border"><td className="px-5 py-4 sm:px-6"><div className="flex items-center gap-3"><Avatar className="size-10">{profile?.avatar_url ? <AvatarImage src={profile.avatar_url} alt={profile.full_name ?? 'Avatar'} /> : null}<AvatarFallback className="bg-primary/10 font-semibold text-primary">{initial}</AvatarFallback></Avatar><div><p className="font-semibold text-foreground">{profile?.full_name ?? 'Current user'} <span className="font-normal text-muted-foreground">(you)</span></p><p className="mt-0.5 text-xs text-muted-foreground">{profile?.email ?? 'No email available'}</p></div></div></td><td className="px-5 py-4"><span className="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{role}</span></td><td className="px-5 py-4 text-muted-foreground">{access.length} assigned capabilities</td><td className="px-5 py-4 sm:px-6"><span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="size-4" />Active</span></td></tr></tbody></table>
        </div>
      </section>

      <section className="app-card p-5 sm:p-6"><div className="flex items-center gap-2"><ShieldCheck className="size-5 text-primary" /><div><h2 className="font-semibold text-foreground">Assigned access</h2><p className="mt-1 text-sm text-muted-foreground">This is the access currently granted to your account by the workspace administrator.</p></div></div><div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{access.map((item) => <div key={item.label} className="rounded-xl border border-border bg-muted/40 p-4"><item.icon className="size-4 text-primary" /><p className="mt-3 text-sm font-semibold text-foreground">{item.label}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{item.description}</p></div>)}</div></section>
    </div>
  )
}
