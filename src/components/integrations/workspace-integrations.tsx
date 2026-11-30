'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, CloudDownload, CloudUpload, FileSpreadsheet, Loader2, Plus, ReceiptText, Save, ShieldCheck, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Category = 'payment' | 'google_sheets'
type PaymentProvider = 'razorpay' | 'cashfree' | 'paytm' | 'stripe' | 'phonepe' | 'custom'
type Integration = { category: Category; provider: string; settings: Record<string, string>; enabled: boolean; status: 'not_connected' | 'configured' | 'error'; lastError: string | null; lastSyncedAt: string | null; credentialsConfigured: boolean }

const PAYMENT_PROVIDERS: Array<{ id: PaymentProvider; name: string; description: string }> = [
  { id: 'razorpay', name: 'Razorpay', description: 'Collect payments with Razorpay merchant credentials.' },
  { id: 'cashfree', name: 'Cashfree', description: 'Connect your Cashfree payment gateway account.' },
  { id: 'paytm', name: 'Paytm', description: 'Store Paytm merchant API credentials securely.' },
  { id: 'stripe', name: 'Stripe', description: 'Use Stripe for international card and payment links.' },
  { id: 'phonepe', name: 'PhonePe', description: 'Prepare PhonePe merchant payment setup.' },
  { id: 'custom', name: 'Other provider', description: 'Save credentials for another supported payment service.' },
]

export function WorkspaceIntegrations() {
  const [integrations, setIntegrations] = useState<Integration[]>([])
  const [loading, setLoading] = useState(true)
  const [dialog, setDialog] = useState<{ category: Category; provider: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [acting, setActing] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/integrations', { cache: 'no-store' })
      const body = await response.json() as { integrations?: Integration[]; error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Could not load integrations.')
      setIntegrations(body.integrations ?? [])
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not load integrations.') } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  const selected = useMemo(() => dialog ? integrations.find((item) => item.category === dialog.category && item.provider === dialog.provider) : undefined, [dialog, integrations])

  function open(category: Category, provider: string) {
    const saved = integrations.find((item) => item.category === category && item.provider === provider)
    setFields(saved?.settings ?? {})
    setDialog({ category, provider })
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!dialog) return
    setSaving(true)
    try {
      const isSheets = dialog.category === 'google_sheets'
      const settings = isSheets ? { spreadsheet_id: fields.spreadsheet_id ?? '', sheet_name: fields.sheet_name ?? 'Contacts' } : { merchant_name: fields.merchant_name ?? '', environment: fields.environment ?? 'test' }
      const credentials = isSheets
        ? { client_id: fields.client_id ?? '', client_secret: fields.client_secret ?? '', refresh_token: fields.refresh_token ?? '' }
        : { account_id: fields.account_id ?? '', api_key: fields.api_key ?? '', api_secret: fields.api_secret ?? '' }
      const response = await fetch('/api/integrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category: dialog.category, provider: dialog.provider, settings, credentials, enabled: true }) })
      const body = await response.json() as { integration?: Integration; error?: string }
      if (!response.ok || !body.integration) throw new Error(body.error ?? 'Could not save integration.')
      setIntegrations((current) => [...current.filter((item) => !(item.category === body.integration!.category && item.provider === body.integration!.provider)), body.integration!])
      setDialog(null); toast.success(`${isSheets ? 'Google Sheets' : PAYMENT_PROVIDERS.find((item) => item.id === dialog.provider)?.name} connection saved securely.`)
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not save integration.') } finally { setSaving(false) }
  }

  async function remove(item: Integration) {
    if (!confirm(`Remove the ${item.provider.replace('_', ' ')} connection? Its stored credentials will be deleted.`)) return
    try {
      const response = await fetch(`/api/integrations?category=${item.category}&provider=${encodeURIComponent(item.provider)}`, { method: 'DELETE' })
      const body = await response.json() as { error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Could not remove integration.')
      setIntegrations((current) => current.filter((value) => value !== item)); toast.success('Integration removed.')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not remove integration.') }
  }

  async function sheetsAction(action: 'export_contacts' | 'export_report' | 'import_contacts') {
    setActing(action)
    try {
      const response = await fetch('/api/integrations/google-sheets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      const body = await response.json() as { message?: string; error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Google Sheets action failed.')
      toast.success(body.message ?? 'Google Sheets action completed.'); void load()
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Google Sheets action failed.') } finally { setActing(null) }
  }

  const sheets = integrations.find((item) => item.category === 'google_sheets' && item.provider === 'google_sheets')
  if (loading) return <section className="app-card animate-pulse p-6"><div className="h-7 w-52 rounded bg-muted" /><div className="mt-5 grid gap-4 md:grid-cols-3"><div className="h-40 rounded-xl bg-muted" /><div className="h-40 rounded-xl bg-muted" /><div className="h-40 rounded-xl bg-muted" /></div></section>

  return <section className="space-y-6" id="integrations">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-semibold text-primary">Connected tools</p><h2 className="mt-1 text-xl font-bold text-foreground">Payments and Google Sheets</h2><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Save payment-provider credentials securely and connect Google Sheets to import contacts or export reports.</p></div><Button onClick={() => open('google_sheets', 'google_sheets')} variant="outline" className="border-border text-foreground hover:bg-muted"><Plus className="size-4" />Connect Google Sheets</Button></div>

    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{PAYMENT_PROVIDERS.map((provider) => {
      const integration = integrations.find((item) => item.category === 'payment' && item.provider === provider.id)
      return <div key={provider.id} className="app-card flex min-h-48 flex-col p-5"><div className="flex items-start justify-between gap-3"><div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><ReceiptText className="size-5" /></div>{integration?.credentialsConfigured ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="size-3.5" />Configured</span> : <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">Not connected</span>}</div><h3 className="mt-4 font-semibold text-foreground">{provider.name}</h3><p className="mt-1 text-sm leading-5 text-muted-foreground">{provider.description}</p><div className="mt-auto flex items-center gap-2 pt-5"><Button size="sm" onClick={() => open('payment', provider.id)} className="bg-primary text-primary-foreground hover:bg-primary/90">{integration ? 'Manage' : 'Connect'}</Button>{integration && <button type="button" onClick={() => void remove(integration)} className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-600" aria-label={`Remove ${provider.name}`}><Trash2 className="size-4" /></button>}</div></div>
    })}</div>

    <div className="app-card overflow-hidden"><div className="flex flex-col justify-between gap-4 border-b border-border bg-gradient-to-r from-secondary/10 via-transparent to-primary/10 px-5 py-5 sm:flex-row sm:items-center sm:px-6"><div className="flex items-start gap-3"><div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><FileSpreadsheet className="size-5" /></div><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-foreground">Google Sheets</h3>{sheets?.credentialsConfigured && <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Connected</span>}</div><p className="mt-1 text-sm text-muted-foreground">Import new contacts, export your contact list, or create a quick workspace report.</p></div></div><div className="flex gap-2"><Button variant="outline" onClick={() => open('google_sheets', 'google_sheets')} className="border-border text-foreground hover:bg-muted">{sheets ? 'Manage' : 'Connect'}</Button>{sheets && <button type="button" onClick={() => void remove(sheets)} className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-600" aria-label="Remove Google Sheets"><Trash2 className="size-4" /></button>}</div></div><div className="grid gap-3 p-5 sm:grid-cols-3 sm:p-6"><ActionButton icon={CloudUpload} title="Export contacts" description="Replace the configured sheet with your current contacts." disabled={!sheets?.credentialsConfigured || acting !== null} loading={acting === 'export_contacts'} onClick={() => void sheetsAction('export_contacts')} /><ActionButton icon={CloudDownload} title="Import contacts" description="Add only new phone numbers from the sheet." disabled={!sheets?.credentialsConfigured || acting !== null} loading={acting === 'import_contacts'} onClick={() => void sheetsAction('import_contacts')} /><ActionButton icon={FileSpreadsheet} title="Export report" description="Create a contacts, conversations, and campaigns report." disabled={!sheets?.credentialsConfigured || acting !== null} loading={acting === 'export_report'} onClick={() => void sheetsAction('export_report')} /></div>{sheets?.lastError && <p className="mx-5 mb-5 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-300 sm:mx-6">{sheets.lastError}</p>}</div>

    <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-900 dark:text-amber-100"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-300" /><p><strong>Keep payments safe:</strong> credentials are encrypted before storage and never returned to your browser. Adding a merchant account does not process any charge by itself—complete the provider&apos;s verification and payment-link/webhook setup before collecting live payments.</p></div>

    {dialog && <IntegrationDialog category={dialog.category} provider={dialog.provider} existing={selected} fields={fields} onChange={(key, value) => setFields((current) => ({ ...current, [key]: value }))} onClose={() => setDialog(null)} onSave={save} saving={saving} />}
  </section>
}

function ActionButton({ icon: Icon, title, description, disabled, loading, onClick }: { icon: typeof CloudUpload; title: string; description: string; disabled: boolean; loading: boolean; onClick: () => void }) {
  return <button type="button" disabled={disabled} onClick={onClick} className="rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"><Icon className="size-5 text-primary" /><p className="mt-3 flex items-center gap-2 font-semibold text-foreground">{loading && <Loader2 className="size-4 animate-spin" />}{title}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p></button>
}

function IntegrationDialog({ category, provider, existing, fields, onChange, onClose, onSave, saving }: { category: Category; provider: string; existing?: Integration; fields: Record<string, string>; onChange: (key: string, value: string) => void; onClose: () => void; onSave: (event: React.FormEvent) => void; saving: boolean }) {
  const isSheets = category === 'google_sheets'; const title = isSheets ? 'Connect Google Sheets' : `Connect ${PAYMENT_PROVIDERS.find((item) => item.id === provider)?.name ?? 'payment provider'}`
  const input = (id: string, label: string, secret = false, placeholder = '') => <div><Label htmlFor={id} className="text-foreground">{label}</Label><Input id={id} type={secret ? 'password' : 'text'} autoComplete="off" value={fields[id] ?? ''} onChange={(event) => onChange(id, event.target.value)} placeholder={existing?.credentialsConfigured && secret ? 'Saved securely — enter a new value to replace it' : placeholder} className="mt-2 bg-card" /></div>
  return <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center"><form onSubmit={onSave} className="w-full max-w-xl rounded-2xl border border-border bg-card p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="integration-title"><div className="flex items-start justify-between gap-4"><div><h2 id="integration-title" className="text-lg font-semibold text-foreground">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{isSheets ? 'Use a Google OAuth client with Sheets access and a refresh token.' : 'Enter the merchant credentials issued by your payment provider.'}</p></div><button type="button" onClick={onClose} className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted" aria-label="Close"><X className="size-5" /></button></div><div className="mt-6 space-y-4">{isSheets ? <><div className="grid gap-4 sm:grid-cols-2">{input('spreadsheet_id', 'Spreadsheet ID', false, 'From the Google Sheets URL')}{input('sheet_name', 'Worksheet name', false, 'Contacts')}</div>{input('client_id', 'Google OAuth client ID', false)}{input('client_secret', 'Google OAuth client secret', true)}{input('refresh_token', 'Google OAuth refresh token', true)}<p className="text-xs leading-5 text-muted-foreground">Grant the OAuth app Google Sheets read/write scope and share the spreadsheet with the Google account that authorised it.</p></> : <><div className="grid gap-4 sm:grid-cols-2">{input('merchant_name', 'Merchant display name', false, 'Your business name')}<div><Label htmlFor="environment" className="text-foreground">Environment</Label><select id="environment" value={fields.environment ?? 'test'} onChange={(event) => onChange('environment', event.target.value)} className="mt-2 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"><option value="test">Test / sandbox</option><option value="live">Live</option></select></div></div>{input('account_id', 'Merchant or account ID', false, 'Merchant ID / account ID')}{input('api_key', 'API key / key ID', true)}{input('api_secret', 'API secret / key secret', true)}<p className="text-xs leading-5 text-muted-foreground">Use sandbox keys until you have finished provider verification. Live payment collection requires the provider&apos;s approved webhook and checkout configuration.</p></>}</div><div className="mt-6 flex justify-end gap-3"><Button type="button" variant="outline" onClick={onClose} className="border-border text-foreground hover:bg-muted">Cancel</Button><Button type="submit" disabled={saving} className="bg-primary text-primary-foreground hover:bg-primary/90">{saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{saving ? 'Saving…' : 'Save connection'}</Button></div></form></div>
}
