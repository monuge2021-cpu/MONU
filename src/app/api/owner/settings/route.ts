import { NextResponse } from 'next/server'
import { getOwnerAccess } from '@/lib/owner-access'
import { createAdminClient } from '@/lib/supabase/admin'

export async function PUT(request: Request) {
  if (!(await getOwnerAccess())) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 })
  const body = await request.json() as { service_name?: string; support_email?: string; maintenance_mode?: boolean }
  const service_name = body.service_name?.trim()
  if (!service_name || service_name.length > 120) return NextResponse.json({ error: 'Service name is required (maximum 120 characters).' }, { status: 400 })
  const support_email = body.support_email?.trim() || null
  if (support_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(support_email)) return NextResponse.json({ error: 'Enter a valid support email.' }, { status: 400 })
  const { data, error } = await createAdminClient().from('platform_settings').update({ service_name, support_email, maintenance_mode: Boolean(body.maintenance_mode), updated_at: new Date().toISOString() }).eq('id', 1).select().single()
  if (error) return NextResponse.json({ error: 'Could not update platform settings.' }, { status: 500 })
  return NextResponse.json({ settings: data })
}
