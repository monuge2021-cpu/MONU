import { createClient } from '@supabase/supabase-js'

/** Server-only client for platform reporting. Never import this from a client component. */
export function createAdminClient() {
  const url = process.env.SUPABASE_INTERNAL_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Platform reporting requires SUPABASE_SERVICE_ROLE_KEY.')

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
