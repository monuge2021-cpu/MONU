import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { encrypt } from '@/lib/whatsapp/encryption'

const PROVIDERS = ['openai', 'gemini', 'anthropic', 'openai_compatible', 'custom'] as const
type Provider = (typeof PROVIDERS)[number]

const DEFAULT_PROMPT = 'You are a helpful WhatsApp Business assistant. Give clear, concise, accurate answers. If you are unsure, offer to connect the customer with a human team member.'

type StoredConfig = {
  provider: Provider
  model: string
  endpoint_url: string | null
  api_key: string
  system_prompt: string
  enabled: boolean
  data_processing_acknowledged: boolean
  status: 'configured' | 'active' | 'error' | 'disabled'
  last_error: string | null
  last_response_at: string | null
  created_at: string
  updated_at: string
}

function isProvider(value: unknown): value is Provider {
  return typeof value === 'string' && (PROVIDERS as readonly string[]).includes(value)
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

/** Blocks local/private destinations before a custom provider URL is saved. */
function parsePublicHttpsUrl(value: unknown): string | null {
  const raw = cleanText(value, 1000)
  if (!raw) return null
  try {
    const url = new URL(raw)
    const host = url.hostname.toLowerCase()
    const privateIpv4 = /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/
    const privateIpv6 = host === '::1' || host.startsWith('fc') || host.startsWith('fd')
    if (url.protocol !== 'https:' || url.username || url.password || host === 'localhost' || host.endsWith('.local') || privateIpv4.test(host) || privateIpv6) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}

function publicConfig(config: Omit<StoredConfig, 'api_key'> & { api_key?: string }) {
  return {
    provider: config.provider,
    model: config.model,
    endpointUrl: config.endpoint_url,
    systemPrompt: config.system_prompt,
    enabled: config.enabled,
    dataProcessingAcknowledged: config.data_processing_acknowledged,
    status: config.status,
    lastError: config.last_error,
    lastResponseAt: config.last_response_at,
    keyConfigured: Boolean(config.api_key),
    createdAt: config.created_at,
    updatedAt: config.updated_at,
  }
}

/** Returns only safe metadata; API keys never leave the server. */
export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data, error } = await supabase
      .from('ai_assistant_config')
      .select('provider, model, endpoint_url, api_key, system_prompt, enabled, data_processing_acknowledged, status, last_error, last_response_at, created_at, updated_at')
      .eq('user_id', user.id)
      .maybeSingle()

    if (error) {
      console.error('[ai-assistant/config] read failed:', error.message)
      return NextResponse.json({ error: 'Could not load AI assistant configuration.' }, { status: 500 })
    }
    return NextResponse.json({ config: data ? publicConfig(data as StoredConfig) : null })
  } catch (error) {
    console.error('[ai-assistant/config] GET failed:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/** Saves encrypted credentials and an explicit auto-reply consent setting. */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json() as Record<string, unknown>
    if (!isProvider(body.provider)) return NextResponse.json({ error: 'Choose a supported AI provider.' }, { status: 400 })

    const provider = body.provider
    const model = cleanText(body.model, 160)
    const systemPrompt = cleanText(body.system_prompt, 4000) || DEFAULT_PROMPT
    const apiKey = cleanText(body.api_key, 10000)
    const enabled = body.enabled === true
    const dataProcessingAcknowledged = body.data_processing_acknowledged === true
    const needsEndpoint = provider === 'openai_compatible' || provider === 'custom'
    const endpointUrl = needsEndpoint ? parsePublicHttpsUrl(body.endpoint_url) : null

    if (!model) return NextResponse.json({ error: 'Model name is required.' }, { status: 400 })
    if (needsEndpoint && !endpointUrl) {
      return NextResponse.json({ error: 'Enter a public HTTPS chat-completions endpoint for this provider.' }, { status: 400 })
    }
    if (enabled && !dataProcessingAcknowledged) {
      return NextResponse.json({ error: 'Confirm data-processing consent before enabling automatic replies.' }, { status: 400 })
    }

    const { data: existing, error: existingError } = await supabase
      .from('ai_assistant_config')
      .select('api_key')
      .eq('user_id', user.id)
      .maybeSingle()
    if (existingError) {
      console.error('[ai-assistant/config] lookup failed:', existingError.message)
      return NextResponse.json({ error: 'Could not save AI assistant configuration.' }, { status: 500 })
    }

    let encryptedApiKey = existing?.api_key as string | undefined
    if (apiKey) {
      try {
        encryptedApiKey = encrypt(apiKey)
      } catch (error) {
        console.error('[ai-assistant/config] encryption failed:', error instanceof Error ? error.message : 'unknown')
        return NextResponse.json({ error: 'Could not securely encrypt the API key. Check the server encryption configuration.' }, { status: 500 })
      }
    }
    if (!encryptedApiKey) return NextResponse.json({ error: 'An API key is required for the first connection.' }, { status: 400 })

    const status = enabled ? 'active' : existing ? 'disabled' : 'configured'
    const row = {
      user_id: user.id,
      provider,
      model,
      endpoint_url: endpointUrl,
      api_key: encryptedApiKey,
      system_prompt: systemPrompt,
      enabled,
      data_processing_acknowledged: dataProcessingAcknowledged,
      status,
      last_error: null,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await supabase
      .from('ai_assistant_config')
      .upsert(row, { onConflict: 'user_id' })
      .select('provider, model, endpoint_url, api_key, system_prompt, enabled, data_processing_acknowledged, status, last_error, last_response_at, created_at, updated_at')
      .single()

    if (error || !data) {
      console.error('[ai-assistant/config] save failed:', error?.message)
      return NextResponse.json({ error: 'Could not save AI assistant configuration.' }, { status: 500 })
    }
    return NextResponse.json({ config: publicConfig(data as StoredConfig) })
  } catch (error) {
    console.error('[ai-assistant/config] POST failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/** Removes the saved AI connection and its encrypted secret for this workspace. */
export async function DELETE() {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { error } = await supabase.from('ai_assistant_config').delete().eq('user_id', user.id)
    if (error) {
      console.error('[ai-assistant/config] delete failed:', error.message)
      return NextResponse.json({ error: 'Could not remove AI assistant configuration.' }, { status: 500 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[ai-assistant/config] DELETE failed:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
