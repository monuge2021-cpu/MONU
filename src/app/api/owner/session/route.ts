import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createOwnerSession, OWNER_SESSION_COOKIE, OWNER_SESSION_MAX_AGE } from '@/lib/owner-session'

export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('role').eq('user_id', user.id).maybeSingle()
  if (profile?.role !== 'owner' && profile?.role !== 'admin') {
    return NextResponse.json({ error: 'This account does not have owner access.' }, { status: 403 })
  }

  const response = NextResponse.json({ success: true })
  response.cookies.set(OWNER_SESSION_COOKIE, createOwnerSession(user.id), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: OWNER_SESSION_MAX_AGE,
  })
  return response
}

export async function DELETE() {
  const response = NextResponse.json({ success: true })
  response.cookies.set(OWNER_SESSION_COOKIE, '', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 0 })
  return response
}
