'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, ClipboardList, Edit3, Loader2, Mail, Plus, ShieldCheck, Trash2, UserPlus, UsersRound, X } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

type TeamRole = 'admin' | 'agent' | 'campaign_manager' | 'analyst' | 'viewer'
type Permission = 'live_chat' | 'contacts' | 'campaigns' | 'automation' | 'analytics' | 'api_integrations' | 'chatbot' | 'team_management'

type TeamMember = {
  id: string
  userId: string
  name: string
  email: string
  avatarUrl: string | null
  role: TeamRole
  permissions: Permission[]
  responsibilities: string
  status: 'active' | 'paused'
}

type TeamResponse = { owner: { name: string; email: string; avatarUrl: string | null }; members: TeamMember[] }
type MemberForm = {
  email: string
  role: TeamRole
  permissions: Permission[]
  responsibilities: string
  status: 'active' | 'paused'
}

const ROLE_OPTIONS: Array<{ value: TeamRole; label: string; description: string }> = [
  { value: 'admin', label: 'Administrator', description: 'Manages operational settings and member access.' },
  { value: 'agent', label: 'Support agent', description: 'Handles customer conversations and contacts.' },
  { value: 'campaign_manager', label: 'Campaign manager', description: 'Creates templates, campaigns, and automation.' },
  { value: 'analyst', label: 'Analyst', description: 'Reviews reporting and workspace performance.' },
  { value: 'viewer', label: 'Viewer', description: 'Has view-only access to assigned areas.' },
]

const ACCESS_AREAS: Array<{ value: Permission; label: string }> = [
  { value: 'live_chat', label: 'Live Chat' }, { value: 'contacts', label: 'Contacts' },
  { value: 'campaigns', label: 'Campaigns' }, { value: 'automation', label: 'Automation' },
  { value: 'analytics', label: 'Analytics' }, { value: 'api_integrations', label: 'API & Webhooks' },
  { value: 'chatbot', label: 'Chatbot' }, { value: 'team_management', label: 'Team Management' },
]

const defaultForm = (): MemberForm => ({ email: '', role: 'agent', permissions: ['live_chat', 'contacts'], responsibilities: '', status: 'active' })

function initials(name: string) {
  return name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'U'
}

function roleLabel(role: TeamRole) {
  return ROLE_OPTIONS.find((item) => item.value === role)?.label ?? role
}

export function TeamMembersManager() {
  const [data, setData] = useState<TeamResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<TeamMember | null>(null)
  const [form, setForm] = useState(defaultForm)

  const loadTeam = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/team/members', { cache: 'no-store' })
      const body = await response.json() as TeamResponse & { error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Could not load team members.')
      setData({ owner: body.owner, members: body.members })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load team members.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadTeam() }, [loadTeam])

  const totalActive = useMemo(() => 1 + (data?.members.filter((member) => member.status === 'active').length ?? 0), [data])

  function openEditor(member?: TeamMember) {
    setEditing(member ?? null)
    setForm(member ? { email: member.email, role: member.role, permissions: member.permissions, responsibilities: member.responsibilities, status: member.status } : defaultForm())
    setEditorOpen(true)
  }

  function togglePermission(permission: Permission) {
    setForm((current) => ({ ...current, permissions: current.permissions.includes(permission) ? current.permissions.filter((item) => item !== permission) : [...current.permissions, permission] }))
  }

  async function saveMember() {
    if (!editing && !form.email.trim()) {
      toast.error('Enter the email address used by your teammate’s account.')
      return
    }
    if (!form.permissions.length) {
      toast.error('Choose at least one access area.')
      return
    }
    setSaving(true)
    try {
      const response = await fetch('/api/team/members', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing ? { id: editing.id, role: form.role, permissions: form.permissions, responsibilities: form.responsibilities, status: form.status } : form),
      })
      const body = await response.json() as { member?: TeamMember; error?: string }
      if (!response.ok || !body.member) throw new Error(body.error ?? 'Could not save team member.')

      setData((current) => {
        if (!current) return current
        const members = editing ? current.members.map((member) => member.id === body.member!.id ? body.member! : member) : [...current.members, body.member!]
        return { ...current, members }
      })
      setEditorOpen(false)
      toast.success(editing ? 'Team member access updated.' : 'Team member added with assigned access.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save team member.')
    } finally {
      setSaving(false)
    }
  }

  async function removeMember(member: TeamMember) {
    if (!confirm(`Remove ${member.name} from this workspace team? Their user account will not be deleted.`)) return
    try {
      const response = await fetch(`/api/team/members?id=${encodeURIComponent(member.id)}`, { method: 'DELETE' })
      const body = await response.json() as { error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Could not remove team member.')
      setData((current) => current ? { ...current, members: current.members.filter((item) => item.id !== member.id) } : current)
      toast.success('Team member removed from this workspace.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not remove team member.')
    }
  }

  if (loading) return <div className="grid gap-4 animate-pulse"><div className="h-32 rounded-2xl bg-muted" /><div className="h-64 rounded-2xl bg-muted" /></div>

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-semibold text-primary">Workspace access</p><h1 className="mt-1 text-2xl font-bold text-foreground">Team Management</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Add registered team accounts, assign their workspace access, and record the work they are responsible for.</p></div><Button onClick={() => openEditor()} className="bg-primary text-primary-foreground hover:bg-primary/90"><Plus className="size-4" />Add team member</Button></div>

      <section className="app-card overflow-hidden"><div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6"><div><h2 className="font-semibold text-foreground">Team members</h2><p className="mt-1 text-sm text-muted-foreground">Member identity, assigned role, access areas, and responsibilities.</p></div><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">{totalActive} active {totalActive === 1 ? 'member' : 'members'}</span></div><div className="overflow-x-auto"><table className="w-full min-w-[58rem] text-left text-sm"><thead className="bg-muted/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3 sm:px-6">Member</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Access</th><th className="px-5 py-3">Assigned work</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 sm:px-6"><span className="sr-only">Actions</span></th></tr></thead><tbody className="divide-y divide-border"><tr><td className="px-5 py-4 sm:px-6"><MemberIdentity name={data?.owner.name ?? 'Workspace owner'} email={data?.owner.email ?? ''} avatarUrl={data?.owner.avatarUrl ?? null} suffix="(you)" /></td><td className="px-5 py-4"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">Workspace owner</span></td><td className="px-5 py-4 text-muted-foreground">Full workspace access</td><td className="px-5 py-4 text-muted-foreground">Workspace administration</td><td className="px-5 py-4"><StatusBadge status="active" /></td><td className="px-5 py-4 sm:px-6" /></tr>{data?.members.map((member) => <tr key={member.id}><td className="px-5 py-4 sm:px-6"><MemberIdentity name={member.name} email={member.email} avatarUrl={member.avatarUrl} /></td><td className="px-5 py-4"><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">{roleLabel(member.role)}</span></td><td className="px-5 py-4"><div className="flex max-w-56 flex-wrap gap-1">{member.permissions.map((permission) => <span key={permission} className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">{ACCESS_AREAS.find((item) => item.value === permission)?.label}</span>)}</div></td><td className="max-w-64 px-5 py-4 text-muted-foreground">{member.responsibilities || 'No work assigned yet'}</td><td className="px-5 py-4"><StatusBadge status={member.status} /></td><td className="px-5 py-4 sm:px-6"><div className="flex items-center justify-end gap-1"><button type="button" onClick={() => openEditor(member)} className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Edit ${member.name}`}><Edit3 className="size-4" /></button><button type="button" onClick={() => void removeMember(member)} className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-600" aria-label={`Remove ${member.name}`}><Trash2 className="size-4" /></button></div></td></tr>)}</tbody></table></div>{!data?.members.length && <div className="border-t border-border px-5 py-10 text-center sm:px-6"><UsersRound className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 font-semibold text-foreground">No additional team members yet</p><p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Ask a teammate to create their account first, then add the email they used to sign in.</p><Button variant="outline" onClick={() => openEditor()} className="mt-4 border-border text-foreground hover:bg-muted"><UserPlus className="size-4" />Add first member</Button></div>}</section>

      <section className="app-card p-5 sm:p-6"><div className="flex items-start gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-5" /></div><div><h2 className="font-semibold text-foreground">How team access works</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">Add only people who already have an account in this system. Their role, access areas, status, and responsibilities remain visible here for the workspace administrator to review and update.</p></div></div></section>

      {editorOpen && <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/50 px-4 py-8 backdrop-blur-sm sm:items-center"><form onSubmit={(event) => { event.preventDefault(); void saveMember() }} className="w-full max-w-2xl rounded-2xl border border-border bg-card p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="team-member-dialog-title"><div className="flex items-start justify-between gap-4"><div><h2 id="team-member-dialog-title" className="text-lg font-semibold text-foreground">{editing ? 'Edit team member access' : 'Add team member'}</h2><p className="mt-1 text-sm text-muted-foreground">{editing ? `Update ${editing.name}’s role, work, and access.` : 'Use the email address from a teammate’s existing account.'}</p></div><button type="button" onClick={() => setEditorOpen(false)} className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close"><X className="size-5" /></button></div><div className="mt-6 space-y-5">{!editing && <div><Label htmlFor="team-member-email" className="text-foreground">Registered account email</Label><div className="relative mt-2"><Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="team-member-email" type="email" required value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} placeholder="teammate@example.com" className="bg-card pl-10" /></div></div>}<div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="team-role" className="text-foreground">Role</Label><select id="team-role" value={form.role} onChange={(event) => setForm((current) => ({ ...current, role: event.target.value as TeamRole }))} className="mt-2 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">{ROLE_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</select><p className="mt-2 text-xs text-muted-foreground">{ROLE_OPTIONS.find((role) => role.value === form.role)?.description}</p></div><div><Label htmlFor="team-status" className="text-foreground">Member status</Label><select id="team-status" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as 'active' | 'paused' }))} className="mt-2 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"><option value="active">Active</option><option value="paused">Paused</option></select><p className="mt-2 text-xs text-muted-foreground">Paused members remain listed but their allocation is on hold.</p></div></div><div><Label className="text-foreground">Access areas</Label><div className="mt-2 grid gap-2 sm:grid-cols-2">{ACCESS_AREAS.map((area) => <label key={area.value} className={cn('flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm', form.permissions.includes(area.value) ? 'border-primary/40 bg-primary/5 text-foreground' : 'border-border bg-card text-muted-foreground')}><input type="checkbox" checked={form.permissions.includes(area.value)} onChange={() => togglePermission(area.value)} className="size-4 accent-primary" />{area.label}</label>)}</div></div><div><Label htmlFor="team-responsibilities" className="text-foreground">Assigned work or responsibilities</Label><Textarea id="team-responsibilities" value={form.responsibilities} onChange={(event) => setForm((current) => ({ ...current, responsibilities: event.target.value }))} maxLength={2000} placeholder="For example: Handle weekday support chats and follow up with new leads." className="mt-2 min-h-28 bg-card" /><p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><ClipboardList className="size-3.5" />This appears in the team directory for the administrator.</p></div></div><div className="mt-6 flex flex-wrap justify-end gap-3"><Button type="button" variant="outline" onClick={() => setEditorOpen(false)} className="border-border text-foreground hover:bg-muted">Cancel</Button><Button type="submit" disabled={saving} className="bg-primary text-primary-foreground hover:bg-primary/90">{saving && <Loader2 className="size-4 animate-spin" />}{saving ? 'Saving…' : editing ? 'Save access' : 'Add team member'}</Button></div></form></div>}
    </div>
  )
}

function MemberIdentity({ name, email, avatarUrl, suffix }: { name: string; email: string; avatarUrl: string | null; suffix?: string }) {
  return <div className="flex items-center gap-3"><Avatar className="size-10">{avatarUrl ? <AvatarImage src={avatarUrl} alt={name} /> : null}<AvatarFallback className="bg-primary/10 font-semibold text-primary">{initials(name)}</AvatarFallback></Avatar><div><p className="font-semibold text-foreground">{name} {suffix && <span className="font-normal text-muted-foreground">{suffix}</span>}</p><p className="mt-0.5 text-xs text-muted-foreground">{email}</p></div></div>
}

function StatusBadge({ status }: { status: 'active' | 'paused' }) {
  return status === 'active' ? <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="size-4" />Active</span> : <span className="rounded-full bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">Paused</span>
}
