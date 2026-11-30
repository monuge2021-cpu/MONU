import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

// Singleton instance — one client shared across the whole browser session.
// Creating multiple clients causes auth-lock contention ("Lock was released
// because another request stole it") and intermittent fetch failures.
let browserClient: SupabaseClient | undefined

export function createClient() {
  if (browserClient) return browserClient

  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const useProxy =
    process.env.NEXT_PUBLIC_SUPABASE_PROXY === 'true' && typeof window !== 'undefined'
  const browserUrl = useProxy ? `${window.location.origin}/api/supabase` : configuredUrl
  // Match the server's cookie name even when the browser uses the app's origin.
  const cookieName = `sb-${new URL(configuredUrl).hostname.split('.')[0]}-auth-token`

  browserClient = createBrowserClient(
    browserUrl,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookieOptions: { name: cookieName } }
  )

  return browserClient
}
