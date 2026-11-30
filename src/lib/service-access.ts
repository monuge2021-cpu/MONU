import type { SupabaseClient } from '@supabase/supabase-js'

export async function canUseWhatsAppService(db: SupabaseClient, userId: string) {
  const { data, error } = await db.from('profiles').select('service_status').eq('user_id', userId).maybeSingle()
  return !error && data?.service_status === 'active'
}
