import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/automations/admin-client'

const ROLES = ['admin', 'agent', 'campaign_manager', 'analyst', 'viewer'] as const
const PERMISSIONS = ['live_chat', 'contacts', 'campaigns', 'automation', 'analytics', 'api_integrations', 'chatbot', 'team_management'] as const
type TeamRole = (typeof ROLES)[number]
type Permission = (typeof PERMISSIONS)[number]

type MemberRow = {
  id: string
  member_user_id: string
  role: TeamRole
  permissions: unknown
  responsibilities: string
  status: 'active' | 'paused'
  created_at: string
}

type ProfileRow = { user_id: string; full_name: string | null; email: string | null; avatar_url: string | null }

function cleanText(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function isRole(value: unknown): value is TeamRole {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}

function cleanPermissions(value: unknown): Permission[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((item): item is Permission => typeof item === 'string' && (PERMISSIONS as readonly string[]).includes(item)))]
}

function publicMember(member: MemberRow, profile: ProfileRow | undefined) {
  return {
    id: member.id,
    userId: member.member_user_id,
    name: profile?.full_name || profile?.email || 'Unnamed member',
    email: profile?.email || '',
    avatarUrl: profile?.avatar_url || null,
    role: member.role,
    permissions: cleanPermissions(member.permissions),
    responsibilities: member.responsibilities,
    status: member.status,
    createdAt: member.created_at,
  }
}

async function requireManager() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name, email, avatar_url')
    .eq('user_id', user.id)
    .maybeSingle()
  if (profile?.role !== 'owner' && profile?.role !== 'admin') {
    return { error: NextResponse.json({ error: 'Only workspace owners and administrators can manage team access.' }, { status: 403 }) }
  }
  return { user, profile }
}

export async function GET() {
  try {
    const manager = await requireManager()
    if ('error' in manager) return manager.error

    const db = supabaseAdmin()
    const { data: rows, error } = await db
      .from('workspace_team_members')
      .select('id, member_user_id, role, permissions, responsibilities, status, created_at')
      .eq('workspace_owner_id', manager.user.id)
      .order('created_at', { ascending: true })
    if (error) {
      console.error('[team/members] list failed:', error.message)
      return NextResponse.json({ error: 'Could not load team members.' }, { status: 500 })
    }

    const memberRows = (rows ?? []) as MemberRow[]
    const ids = memberRows.map((row) => row.member_user_id)
    const { data: profiles } = ids.length
      ? await db.from('profiles').select('user_id, full_name, email, avatar_url').in('user_id', ids)
      : { data: [] as ProfileRow[] }
    const profileById = new Map(((profiles ?? []) as ProfileRow[]).map((profile) => [profile.user_id, profile]))

    return NextResponse.json({
      owner: { name: manager.profile.full_name || manager.profile.email || 'Workspace owner', email: manager.profile.email || '', avatarUrl: manager.profile.avatar_url || null },
      members: memberRows.map((row) => publicMember(row, profileById.get(row.member_user_id))),
    })
  } catch (error) {
    console.error('[team/members] GET failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const manager = await requireManager()
    if ('error' in manager) return manager.error
    const body = await request.json() as Record<string, unknown>
    const email = cleanText(body.email, 320).toLowerCase()
    const role = isRole(body.role) ? body.role : 'agent'
    const permissions = cleanPermissions(body.permissions)
    const responsibilities = cleanText(body.responsibilities, 2000)

    if (!email || !email.includes('@')) return NextResponse.json({ error: 'Enter a valid registered team-member email address.' }, { status: 400 })

    const db = supabaseAdmin()
    const { data: profile, error: profileError } = await db
      .from('profiles')
      .select('user_id, full_name, email, avatar_url')
      .eq('email', email)
      .maybeSingle()
    if (profileError) {
      console.error('[team/members] profile lookup failed:', profileError.message)
      return NextResponse.json({ error: 'Could not find the team member account.' }, { status: 500 })
    }
    if (!profile) return NextResponse.json({ error: 'This person needs to create their account before you can grant workspace access.' }, { status: 404 })
    if (profile.user_id === manager.user.id) return NextResponse.json({ error: 'Your owner account already has workspace access.' }, { status: 400 })

    const { data: member, error: insertError } = await db
      .from('workspace_team_members')
      .insert({ workspace_owner_id: manager.user.id, member_user_id: profile.user_id, role, permissions, responsibilities, status: body.status === 'paused' ? 'paused' : 'active', created_by: manager.user.id })
      .select('id, member_user_id, role, permissions, responsibilities, status, created_at')
      .single()
    if (insertError || !member) {
      const duplicate = insertError?.code === '23505'
      return NextResponse.json({ error: duplicate ? 'This user is already a team member.' : 'Could not add the team member.' }, { status: duplicate ? 409 : 500 })
    }
    return NextResponse.json({ member: publicMember(member as MemberRow, profile as ProfileRow) }, { status: 201 })
  } catch (error) {
    console.error('[team/members] POST failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const manager = await requireManager()
    if ('error' in manager) return manager.error
    const body = await request.json() as Record<string, unknown>
    const id = cleanText(body.id, 80)
    if (!id) return NextResponse.json({ error: 'Team member ID is required.' }, { status: 400 })

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (body.role !== undefined) {
      if (!isRole(body.role)) return NextResponse.json({ error: 'Choose a valid team role.' }, { status: 400 })
      patch.role = body.role
    }
    if (body.permissions !== undefined) patch.permissions = cleanPermissions(body.permissions)
    if (body.responsibilities !== undefined) patch.responsibilities = cleanText(body.responsibilities, 2000)
    if (body.status !== undefined) {
      if (body.status !== 'active' && body.status !== 'paused') return NextResponse.json({ error: 'Choose a valid member status.' }, { status: 400 })
      patch.status = body.status
    }

    const db = supabaseAdmin()
    const { data: member, error } = await db
      .from('workspace_team_members')
      .update(patch)
      .eq('id', id)
      .eq('workspace_owner_id', manager.user.id)
      .select('id, member_user_id, role, permissions, responsibilities, status, created_at')
      .maybeSingle()
    if (error || !member) return NextResponse.json({ error: 'Team member not found or could not be updated.' }, { status: 404 })

    const { data: profile } = await db.from('profiles').select('user_id, full_name, email, avatar_url').eq('user_id', member.member_user_id).maybeSingle()
    return NextResponse.json({ member: publicMember(member as MemberRow, profile as ProfileRow | undefined) })
  } catch (error) {
    console.error('[team/members] PATCH failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const manager = await requireManager()
    if ('error' in manager) return manager.error
    const id = cleanText(new URL(request.url).searchParams.get('id'), 80)
    if (!id) return NextResponse.json({ error: 'Team member ID is required.' }, { status: 400 })

    const { error } = await supabaseAdmin()
      .from('workspace_team_members')
      .delete()
      .eq('id', id)
      .eq('workspace_owner_id', manager.user.id)
    if (error) return NextResponse.json({ error: 'Could not remove the team member.' }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[team/members] DELETE failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
