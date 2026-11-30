'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Bot, CheckCircle2, Eye, EyeOff, KeyRound, Save, ShieldCheck, Sparkles, Trash2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

type Provider = 'openai' | 'gemini' | 'anthropic' | 'openai_compatible' | 'custom'
type AssistantStatus = 'configured' | 'active' | 'error' | 'disabled'

type AssistantConfig = {
  provider: Provider
  model: string
  endpointUrl: string | null
  systemPrompt: string
  enabled: boolean
  dataProcessingAcknowledged: boolean
  status: AssistantStatus
  lastError: string | null
  lastResponseAt: string | null
  keyConfigured: boolean
}

const DEFAULT_PROMPT = 'You are a helpful WhatsApp Business assistant. Give clear, concise, accurate answers. If you are unsure, offer to connect the customer with a human team member.'

const PROVIDERS: Array<{ id: Provider; name: string; description: string; defaultModel: string }> = [
  { id: 'openai', name: 'ChatGPT / OpenAI', description: 'Use OpenAI models such as GPT-4o mini.', defaultModel: 'gpt-4o-mini' },
  { id: 'gemini', name: 'Google Gemini', description: 'Use Gemini models from Google AI Studio.', defaultModel: 'gemini-2.0-flash' },
  { id: 'anthropic', name: 'Anthropic Claude', description: 'Connect Claude for thoughtful, policy-aware replies.', defaultModel: 'claude-3-5-haiku-latest' },
  { id: 'openai_compatible', name: 'OpenAI-compatible', description: 'Connect providers with a compatible chat-completions API.', defaultModel: 'your-model-name' },
  { id: 'custom', name: 'Custom AI endpoint', description: 'Use your secure, HTTPS OpenAI-compatible endpoint.', defaultModel: 'your-model-name' },
]

const statusStyle: Record<AssistantStatus, { label: string; className: string }> = {
  active: { label: 'Auto-replies active', className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' },
  configured: { label: 'Connection saved', className: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  disabled: { label: 'Auto-replies paused', className: 'bg-muted text-muted-foreground' },
  error: { label: 'Needs attention', className: 'bg-red-500/10 text-red-600 dark:text-red-300' },
}

export function AiAssistantConfig() {
  const [config, setConfig] = useState<AssistantConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [showApiKey, setShowApiKey] = useState(false)
  const [provider, setProvider] = useState<Provider>('openai')
  const [model, setModel] = useState('gpt-4o-mini')
  const [endpointUrl, setEndpointUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_PROMPT)
  const [enabled, setEnabled] = useState(false)
  const [dataProcessingAcknowledged, setDataProcessingAcknowledged] = useState(false)

  const providerInfo = useMemo(() => PROVIDERS.find((item) => item.id === provider) ?? PROVIDERS[0], [provider])
  const needsEndpoint = provider === 'openai_compatible' || provider === 'custom'
  const currentStatus = config ? statusStyle[config.status] : null

  const loadConfig = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/ai-assistant/config', { cache: 'no-store' })
      const body = await response.json() as { config?: AssistantConfig | null; error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Could not load AI assistant configuration.')

      const saved = body.config ?? null
      setConfig(saved)
      if (saved) {
        setProvider(saved.provider)
        setModel(saved.model)
        setEndpointUrl(saved.endpointUrl ?? '')
        setSystemPrompt(saved.systemPrompt)
        setEnabled(saved.enabled)
        setDataProcessingAcknowledged(saved.dataProcessingAcknowledged)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load AI assistant configuration.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  function chooseProvider(nextProvider: Provider) {
    const next = PROVIDERS.find((item) => item.id === nextProvider)!
    setProvider(nextProvider)
    setModel(next.defaultModel)
    if (nextProvider !== 'openai_compatible' && nextProvider !== 'custom') setEndpointUrl('')
  }

  async function handleSave() {
    if (!config && !apiKey.trim()) {
      toast.error('Enter an API key to create the AI assistant connection.')
      return
    }
    if (needsEndpoint && !endpointUrl.trim()) {
      toast.error('Enter a public HTTPS chat-completions endpoint.')
      return
    }
    if (enabled && !dataProcessingAcknowledged) {
      toast.error('Confirm the data-processing consent before enabling automatic replies.')
      return
    }

    setSaving(true)
    try {
      const response = await fetch('/api/ai-assistant/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model,
          endpoint_url: endpointUrl,
          api_key: apiKey,
          system_prompt: systemPrompt,
          enabled,
          data_processing_acknowledged: dataProcessingAcknowledged,
        }),
      })
      const body = await response.json() as { config?: AssistantConfig; error?: string }
      if (!response.ok || !body.config) throw new Error(body.error ?? 'Could not save AI assistant configuration.')

      setConfig(body.config)
      setApiKey('')
      toast.success(enabled ? 'AI assistant saved and automatic replies are enabled.' : 'AI assistant connection saved securely.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save AI assistant configuration.')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove() {
    if (!confirm('Remove this AI assistant connection? The encrypted API key and settings will be deleted.')) return
    setRemoving(true)
    try {
      const response = await fetch('/api/ai-assistant/config', { method: 'DELETE' })
      const body = await response.json() as { error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Could not remove AI assistant connection.')
      setConfig(null)
      setApiKey('')
      setEnabled(false)
      setDataProcessingAcknowledged(false)
      toast.success('AI assistant connection removed.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not remove AI assistant connection.')
    } finally {
      setRemoving(false)
    }
  }

  if (loading) {
    return <section id="ai-assistant" className="app-card animate-pulse p-6"><div className="h-6 w-44 rounded bg-muted" /><div className="mt-5 grid gap-4 lg:grid-cols-2"><div className="h-72 rounded-xl bg-muted" /><div className="h-72 rounded-xl bg-muted" /></div></section>
  }

  return (
    <section id="ai-assistant" className="app-card overflow-hidden scroll-mt-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border bg-gradient-to-r from-primary/10 via-transparent to-secondary/10 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/25"><Bot className="size-5" /></div>
          <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold text-foreground">AI Assistant</h2>{currentStatus && <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', currentStatus.className)}>{currentStatus.label}</span>}</div><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Connect your preferred AI provider to help handle customer conversations in WhatsApp.</p></div>
        </div>
        {config?.lastResponseAt && <p className="text-xs text-muted-foreground">Last AI reply: {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(config.lastResponseAt))}</p>}
      </div>

      <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.9fr)] sm:p-6">
        <form className="space-y-6" onSubmit={(event) => { event.preventDefault(); void handleSave() }}>
          <div>
            <div className="mb-3 flex items-center gap-2"><Sparkles className="size-4 text-primary" /><Label className="text-sm font-semibold text-foreground">Choose your AI provider</Label></div>
            <div className="grid gap-2 sm:grid-cols-2">
              {PROVIDERS.map((item) => <button key={item.id} type="button" onClick={() => chooseProvider(item.id)} className={cn('rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40', provider === item.id ? 'border-primary bg-primary/10 shadow-sm' : 'border-border bg-card hover:border-primary/40 hover:bg-muted/70')}><p className="text-sm font-semibold text-foreground">{item.name}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{item.description}</p></button>)}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="ai-model" className="text-foreground">Model</Label><Input id="ai-model" value={model} onChange={(event) => setModel(event.target.value)} maxLength={160} placeholder={providerInfo.defaultModel} className="mt-2 bg-card" /></div>
            {needsEndpoint && <div><Label htmlFor="ai-endpoint" className="text-foreground">Chat-completions endpoint</Label><Input id="ai-endpoint" type="url" value={endpointUrl} onChange={(event) => setEndpointUrl(event.target.value)} placeholder="https://api.example.com/v1/chat/completions" className="mt-2 bg-card" /></div>}
          </div>

          <div><Label htmlFor="ai-api-key" className="text-foreground">API key</Label><div className="relative mt-2"><KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="ai-api-key" type={showApiKey ? 'text' : 'password'} value={apiKey} onChange={(event) => setApiKey(event.target.value)} autoComplete="off" placeholder={config?.keyConfigured ? 'Saved securely — enter a new key to replace it' : 'Paste your provider API key'} className="bg-card pl-10 pr-11" /><button type="button" onClick={() => setShowApiKey((current) => !current)} className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={showApiKey ? 'Hide API key' : 'Show API key'}>{showApiKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div><p className="mt-2 text-xs text-muted-foreground">Your key is encrypted before it is stored. It is never shown again in this workspace.</p></div>

          <div><Label htmlFor="ai-system-prompt" className="text-foreground">Assistant instructions</Label><Textarea id="ai-system-prompt" value={systemPrompt} onChange={(event) => setSystemPrompt(event.target.value)} maxLength={4000} className="mt-2 min-h-28 bg-card" /><p className="mt-2 text-xs text-muted-foreground">Set your brand voice, scope, escalation rule, and information the assistant should not invent.</p></div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/50 p-4">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="mt-0.5 size-4 accent-primary" />
            <span><span className="block text-sm font-semibold text-foreground">Enable automatic WhatsApp replies</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">When enabled, the assistant can answer incoming text messages using the provider and model above. It only replies within WhatsApp&apos;s 24-hour customer-service window.</span></span>
          </label>

          {enabled && <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4"><input type="checkbox" checked={dataProcessingAcknowledged} onChange={(event) => setDataProcessingAcknowledged(event.target.checked)} className="mt-0.5 size-4 accent-primary" /><span><span className="block text-sm font-semibold text-foreground">I have the required customer consent</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">I understand that incoming message text is sent to the selected AI provider to generate a reply, and I will follow Meta&apos;s WhatsApp Business Messaging Policy.</span></span></label>}

          <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={saving} className="bg-primary text-primary-foreground hover:bg-primary/90"><Save className="size-4" />{saving ? 'Saving…' : config ? 'Save changes' : 'Save AI assistant'}</Button>{config && <Button type="button" variant="outline" disabled={removing} onClick={() => void handleRemove()} className="border-red-500/30 text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-300"><Trash2 className="size-4" />{removing ? 'Removing…' : 'Remove connection'}</Button>}</div>
        </form>

        <aside className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/40 p-5"><div className="flex items-center gap-2"><ShieldCheck className="size-5 text-primary" /><h3 className="font-semibold text-foreground">Safe AI replies</h3></div><ul className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground"><li className="flex gap-2"><CheckCircle2 className="mt-1 size-3.5 shrink-0 text-secondary" />The API key is encrypted at rest and never returned to the browser.</li><li className="flex gap-2"><CheckCircle2 className="mt-1 size-3.5 shrink-0 text-secondary" />Only your own workspace can access this connection.</li><li className="flex gap-2"><CheckCircle2 className="mt-1 size-3.5 shrink-0 text-secondary" />WhatsApp&apos;s 24-hour customer-service window still applies to every AI reply.</li><li className="flex gap-2"><CheckCircle2 className="mt-1 size-3.5 shrink-0 text-secondary" />Use a clear human-handoff instruction when a request needs your team.</li></ul></div>
          {config?.lastError && <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4"><div className="flex gap-2"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-red-500" /><div><p className="text-sm font-semibold text-foreground">Latest connection issue</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{config.lastError}</p></div></div></div>}
          <div className="rounded-xl border border-primary/15 bg-primary/5 p-4"><p className="text-sm font-semibold text-foreground">Works with more than three providers</p><p className="mt-1 text-xs leading-5 text-muted-foreground">For any provider with an OpenAI-compatible HTTPS chat-completions API, select OpenAI-compatible or Custom AI endpoint.</p></div>
        </aside>
      </div>
    </section>
  )
}
