import { NextResponse } from 'next/server'
import { getOwnerAccess } from '@/lib/owner-access'
import { createAdminClient } from '@/lib/supabase/admin'

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  const owner = await getOwnerAccess()
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 })
  const { userId } = await context.params
  if (userId === owner.user.id) return NextResponse.json({ error: 'Use your profile settings for the owner account.' }, { status: 400 })
  const body = await request.json() as { service_status?: string; owner_notes?: string }
  const update: { service_status?: 'active' | 'disabled'; service_disabled_at?: string | null; owner_notes?: string | null } = {}
  if (body.service_status !== undefined) {
    if (body.service_status !== 'active' && body.service_status !== 'disabled') return NextResponse.json({ error: 'Invalid service status.' }, { status: 400 })
    update.service_status = body.service_status
    update.service_disabled_at = body.service_status === 'disabled' ? new Date().toISOString() : null
  }
  if (body.owner_notes !== undefined) update.owner_notes = body.owner_notes.trim().slice(0, 2_000) || null
  if (Object.keys(update).length === 0) return NextResponse.json({ error: 'No changes supplied.' }, { status: 400 })
  const { data, error } = await createAdminClient().from('profiles').update(update).eq('user_id', userId).select('user_id, service_status, service_disabled_at, owner_notes').maybeSingle()
  if (error || !data) return NextResponse.json({ error: 'Client was not found or could not be updated.' }, { status: 404 })
  return NextResponse.json({ client: data })
}
