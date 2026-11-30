import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from '@/lib/owner-session'

export async function getOwnerAccess() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase.from('profiles').select('role').eq('user_id', user.id).maybeSingle()
  if (profile?.role !== 'owner' && profile?.role !== 'admin') return null
  const cookieStore = await cookies()
  if (!verifyOwnerSession(cookieStore.get(OWNER_SESSION_COOKIE)?.value, user.id)) return null
  return { user, supabase }
}
