import type { SupabaseClient } from '@supabase/supabase-js'
import type { Conversation } from '@/types'

/** Reuse legacy thread IDs. New threads share a stable key for simultaneous opens. */
export async function openConversation(db: SupabaseClient, userId: string, contactId: string): Promise<Conversation> {
  const find = () => db.from('conversations')
    .select('*, contact:contacts(*)').eq('user_id', userId).eq('contact_id', contactId)
    .order('created_at', { ascending: false }).order('id').limit(1).maybeSingle()
  const existing = await find()
  if (existing.error) throw existing.error
  if (existing.data) return existing.data
  const created = await db.from('conversations')
    .insert({ id: contactId, user_id: userId, contact_id: contactId })
    .select('*, contact:contacts(*)').single()
  if (!created.error) return created.data
  if (created.error.code === '23505') {
    const concurrent = await find()
    if (concurrent.error) throw concurrent.error
    if (concurrent.data) return concurrent.data
  }
  throw created.error
}
