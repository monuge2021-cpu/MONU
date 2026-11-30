import { decrypt } from '@/lib/whatsapp/encryption'
import { engineSendText } from '@/lib/automations/meta-send'
import { supabaseAdmin } from '@/lib/automations/admin-client'

/** Providers exposed in the workspace AI Assistant integration. */
export type AiAssistantProvider =
  | 'openai'
  | 'gemini'
  | 'anthropic'
  | 'openai_compatible'
  | 'custom'

type AssistantConfig = {
  provider: AiAssistantProvider
  model: string
  endpoint_url: string | null
  api_key: string
  system_prompt: string | null
  enabled: boolean
  data_processing_acknowledged: boolean
}

export type AiAssistantRunResult = {
  attempted: boolean
  sent: boolean
  reason?: string
}

export type AiAssistantRunInput = {
  userId: string
  contactId: string
  conversationId: string
  inboundText: string
}

const REQUEST_TIMEOUT_MS = 15_000
const MAX_INPUT_CHARS = 6_000
const MAX_SYSTEM_PROMPT_CHARS = 4_000
const MAX_REPLY_CHARS = 1_500

const PROVIDERS = new Set<AiAssistantProvider>([
  'openai',
  'gemini',
  'anthropic',
  'openai_compatible',
  'custom',
])

/**
 * Runs the opt-in AI auto-reply for one inbound text message. This function is
 * server-only: it is called by the WhatsApp webhook after the incoming message
 * is persisted. `engineSendText` remains the sole WhatsApp sender, so the
 * existing tenant, service-pause and 24-hour customer-service window checks
 * still apply before a reply can leave the platform.
 */
export async function runConfiguredAssistant(
  input: AiAssistantRunInput,
): Promise<AiAssistantRunResult> {
  const inboundText = trimText(input.inboundText, MAX_INPUT_CHARS)
  if (!inboundText) return { attempted: false, sent: false, reason: 'no_text' }

  const db = supabaseAdmin()
  const { data, error } = await db
    .from('ai_assistant_config')
    .select(
      'provider, model, endpoint_url, api_key, system_prompt, enabled, data_processing_acknowledged',
    )
    .eq('user_id', input.userId)
    .maybeSingle()

  if (error) {
    // This can happen while a deployment is waiting for its migration. Do not
    // disrupt Meta's webhook acknowledgement or expose any provider details.
    console.error('[ai-assistant] configuration lookup failed')
    return { attempted: false, sent: false, reason: 'config_unavailable' }
  }

  const config = data as AssistantConfig | null
  if (!config?.enabled) return { attempted: false, sent: false, reason: 'disabled' }
  if (!config.data_processing_acknowledged) {
    return { attempted: false, sent: false, reason: 'processing_not_acknowledged' }
  }
  if (!PROVIDERS.has(config.provider)) {
    await updateAssistantStatus(input.userId, {
      status: 'error',
      last_error: 'Unsupported AI provider configuration.',
    })
    return { attempted: false, sent: false, reason: 'unsupported_provider' }
  }

  let apiKey: string
  try {
    apiKey = decrypt(config.api_key)
  } catch {
    await updateAssistantStatus(input.userId, {
      status: 'error',
      last_error: 'The saved AI API key cannot be decrypted. Re-save the connection.',
    })
    return { attempted: false, sent: false, reason: 'key_unavailable' }
  }

  try {
    const reply = await generateAssistantReply({
      provider: config.provider,
      model: config.model,
      endpointUrl: config.endpoint_url,
      apiKey,
      systemPrompt: trimText(
        config.system_prompt || DEFAULT_SYSTEM_PROMPT,
        MAX_SYSTEM_PROMPT_CHARS,
      ),
      userMessage: inboundText,
    })

    if (!reply) {
      throw new Error('The AI provider returned an empty reply.')
    }

    // The shared automation sender verifies the customer-service window at
    // send time, stores the bot message in the inbox, and keeps the client
    // isolation rules used by every other automated WhatsApp send.
    await engineSendText({
      userId: input.userId,
      contactId: input.contactId,
      conversationId: input.conversationId,
      text: trimText(reply, MAX_REPLY_CHARS),
    })

    await updateAssistantStatus(input.userId, {
      status: 'active',
      last_error: null,
      last_response_at: new Date().toISOString(),
    })
    return { attempted: true, sent: true }
  } catch (error) {
    const safeMessage = toSafeErrorMessage(error)
    await updateAssistantStatus(input.userId, {
      status: 'error',
      last_error: safeMessage,
    })
    console.error('[ai-assistant] reply failed:', safeMessage)
    return { attempted: true, sent: false, reason: 'reply_failed' }
  }
}

export const DEFAULT_SYSTEM_PROMPT =
  'You are a helpful WhatsApp Business assistant. Be clear, friendly, concise, and accurate. If you are unsure, ask a short clarifying question. Do not claim to perform actions you cannot perform.'

type GenerateInput = {
  provider: AiAssistantProvider
  model: string
  endpointUrl: string | null
  apiKey: string
  systemPrompt: string
  userMessage: string
}

async function generateAssistantReply(input: GenerateInput): Promise<string> {
  const model = input.model.trim()
  if (!model) throw new Error('Choose an AI model before enabling replies.')

  switch (input.provider) {
    case 'openai':
      return requestOpenAiCompatible({
        endpoint: 'https://api.openai.com/v1/chat/completions',
        ...input,
      })
    case 'openai_compatible':
    case 'custom':
      return requestOpenAiCompatible({
        endpoint: getCompatibleEndpoint(input.endpointUrl),
        ...input,
      })
    case 'gemini':
      return requestGemini(input)
    case 'anthropic':
      return requestAnthropic(input)
  }
}

async function requestOpenAiCompatible(
  input: GenerateInput & { endpoint: string },
): Promise<string> {
  const response = await requestJson(input.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: input.model.trim(),
      messages: [
        { role: 'system', content: input.systemPrompt },
        { role: 'user', content: input.userMessage },
      ],
      max_tokens: 350,
      temperature: 0.3,
    }),
  })

  const choices = asArray(asRecord(response).choices)
  const first = asRecord(choices[0])
  const content = asRecord(first.message).content
  if (typeof content === 'string') return content.trim()

  // A few compatible APIs return content blocks instead of a single string.
  return asArray(content)
    .map((part) => asRecord(part).text)
    .filter((text): text is string => typeof text === 'string')
    .join('\n')
    .trim()
}

async function requestGemini(input: GenerateInput): Promise<string> {
  const model = encodeURIComponent(input.model.trim())
  const response = await requestJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': input.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: input.userMessage }] }],
        generationConfig: { maxOutputTokens: 350, temperature: 0.3 },
      }),
    },
  )

  const candidate = asRecord(asArray(asRecord(response).candidates)[0])
  return asArray(asRecord(candidate.content).parts)
    .map((part) => asRecord(part).text)
    .filter((text): text is string => typeof text === 'string')
    .join('\n')
    .trim()
}

async function requestAnthropic(input: GenerateInput): Promise<string> {
  const response = await requestJson('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': input.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: input.model.trim(),
      max_tokens: 350,
      system: input.systemPrompt,
      messages: [{ role: 'user', content: input.userMessage }],
      temperature: 0.3,
    }),
  })

  return asArray(asRecord(response).content)
    .map((part) => asRecord(part).text)
    .filter((text): text is string => typeof text === 'string')
    .join('\n')
    .trim()
}

async function requestJson(url: string, init: RequestInit): Promise<unknown> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: 'error',
    })
    const raw = await response.text()
    if (!response.ok) {
      throw new Error(`AI provider request failed (${response.status}): ${raw.slice(0, 240)}`)
    }
    try {
      return JSON.parse(raw) as unknown
    } catch {
      throw new Error('AI provider returned an invalid response.')
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('AI provider request timed out.')
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Validates a custom OpenAI-compatible endpoint before the server calls it.
 * Custom endpoints must be public HTTPS URLs; private and loopback hosts are
 * rejected so an account cannot turn the webhook into an internal-network
 * request primitive.
 */
export function isSafeCustomAiEndpoint(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return false
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return false
    if (host === '::1' || host.startsWith('fc') || host.startsWith('fd')) return false
    if (/^127\./.test(host) || /^10\./.test(host) || /^0\./.test(host) || /^169\.254\./.test(host) || /^192\.168\./.test(host)) return false
    const octets = host.match(/^172\.(\d{1,3})\./)
    if (octets && Number(octets[1]) >= 16 && Number(octets[1]) <= 31) return false
    return true
  } catch {
    return false
  }
}

function getCompatibleEndpoint(value: string | null): string {
  if (!value || !isSafeCustomAiEndpoint(value)) {
    throw new Error('Use a public HTTPS chat-completions endpoint for the compatible AI provider.')
  }
  return value
}

async function updateAssistantStatus(
  userId: string,
  patch: Record<string, string | null>,
): Promise<void> {
  try {
    await supabaseAdmin()
      .from('ai_assistant_config')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
  } catch {
    // A status write must never turn a provider or Meta failure into a webhook
    // failure. The original error is still returned to the caller.
  }
}

function trimText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

function toSafeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : 'AI assistant request failed.'
  // API keys are never intentionally included in provider errors, but strip
  // bearer-like fragments defensively before a message is persisted or logged.
  return message
    .replace(/(bearer\s+)[^\s,;]+/gi, '$1[redacted]')
    .replace(/(api[_ -]?key\s*[=:]\s*)[^\s,;]+/gi, '$1[redacted]')
    .slice(0, 500)
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}
