import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { encrypt } from '@/lib/whatsapp/encryption'

const PAYMENT_PROVIDERS = ['razorpay', 'cashfree', 'paytm', 'stripe', 'phonepe', 'custom'] as const
const CATEGORIES = ['payment', 'google_sheets'] as const
type Category = (typeof CATEGORIES)[number]

type StoredIntegration = {
  category: Category; provider: string; encrypted_credentials: string | null; settings: Record<string, unknown>
  enabled: boolean; status: 'not_connected' | 'configured' | 'error'; last_error: string | null; last_synced_at: string | null; updated_at: string
}

function isCategory(value: unknown): value is Category { return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value) }
function cleanText(value: unknown, maxLength: number) { return typeof value === 'string' ? value.trim().slice(0, maxLength) : '' }
function publicIntegration(row: StoredIntegration) {
  return { category: row.category, provider: row.provider, settings: row.settings ?? {}, enabled: row.enabled, status: row.status, lastError: row.last_error, lastSyncedAt: row.last_synced_at, credentialsConfigured: Boolean(row.encrypted_credentials), updatedAt: row.updated_at }
}

/** Lists safe metadata only. Credentials never leave the server. */
export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { data, error } = await supabase.from('workspace_integrations').select('category, provider, encrypted_credentials, settings, enabled, status, last_error, last_synced_at, updated_at').eq('user_id', user.id).order('updated_at', { ascending: false })
    if (error) return NextResponse.json({ error: 'Could not load integrations.' }, { status: 500 })
    return NextResponse.json({ integrations: (data ?? []).map((row) => publicIntegration(row as StoredIntegration)) })
  } catch (error) {
    console.error('[integrations] GET failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/** Encrypts and stores a provider connection. */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await request.json() as Record<string, unknown>
    if (!isCategory(body.category)) return NextResponse.json({ error: 'Choose a supported integration category.' }, { status: 400 })
    const category = body.category
    const provider = cleanText(body.provider, 64).toLowerCase()
    if (!provider) return NextResponse.json({ error: 'Choose a provider.' }, { status: 400 })
    if (category === 'payment' && !(PAYMENT_PROVIDERS as readonly string[]).includes(provider)) return NextResponse.json({ error: 'Choose a supported payment provider.' }, { status: 400 })
    if (category === 'google_sheets' && provider !== 'google_sheets') return NextResponse.json({ error: 'Choose Google Sheets for this integration.' }, { status: 400 })

    const toCleanRecord = (value: unknown, maxLength: number) => value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, cleanText(item, maxLength)]).filter(([, item]) => item)) : {}
    const settings = toCleanRecord(body.settings, 512)
    const credentials = toCleanRecord(body.credentials, 10000)
    const { data: existing, error: existingError } = await supabase.from('workspace_integrations').select('encrypted_credentials').eq('user_id', user.id).eq('category', category).eq('provider', provider).maybeSingle()
    if (existingError) return NextResponse.json({ error: 'Could not save this integration.' }, { status: 500 })
    let encryptedCredentials = existing?.encrypted_credentials as string | undefined
    if (Object.keys(credentials).length) {
      try { encryptedCredentials = encrypt(JSON.stringify(credentials)) } catch { return NextResponse.json({ error: 'Could not encrypt the credentials. Check the server encryption configuration.' }, { status: 500 }) }
    }
    if (!encryptedCredentials) return NextResponse.json({ error: 'Enter the provider credentials to save this connection.' }, { status: 400 })
    const { data, error } = await supabase.from('workspace_integrations').upsert({ user_id: user.id, category, provider, encrypted_credentials: encryptedCredentials, settings, enabled: body.enabled === true, status: 'configured', last_error: null, updated_at: new Date().toISOString() }, { onConflict: 'user_id,category,provider' }).select('category, provider, encrypted_credentials, settings, enabled, status, last_error, last_synced_at, updated_at').single()
    if (error || !data) return NextResponse.json({ error: 'Could not save this integration.' }, { status: 500 })
    return NextResponse.json({ integration: publicIntegration(data as StoredIntegration) })
  } catch (error) {
    console.error('[integrations] POST failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const url = new URL(request.url); const category = url.searchParams.get('category'); const provider = cleanText(url.searchParams.get('provider'), 64).toLowerCase()
    if (!isCategory(category) || !provider) return NextResponse.json({ error: 'Integration details are required.' }, { status: 400 })
    const { error } = await supabase.from('workspace_integrations').delete().eq('user_id', user.id).eq('category', category).eq('provider', provider)
    if (error) return NextResponse.json({ error: 'Could not remove this integration.' }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[integrations] DELETE failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
