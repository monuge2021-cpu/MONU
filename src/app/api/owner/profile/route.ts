import { NextResponse } from 'next/server'
import { getOwnerAccess } from '@/lib/owner-access'

export async function PATCH(request: Request) {
  const owner = await getOwnerAccess()
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 })
  const { full_name } = await request.json() as { full_name?: string }
  const name = full_name?.trim()
  if (!name || name.length > 120) return NextResponse.json({ error: 'Enter a display name of up to 120 characters.' }, { status: 400 })
  const { data, error } = await owner.supabase.from('profiles').update({ full_name: name }).eq('user_id', owner.user.id).select('full_name').single()
  if (error) return NextResponse.json({ error: 'Could not update owner profile.' }, { status: 500 })
  return NextResponse.json({ profile: data })
}
