'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Script from 'next/script'
import { ArrowLeftRight, BookOpen, CheckCircle2, ChevronDown, Folder, MessageCircle, Phone, Plus, Store } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

const endpoint = '/api/whatsapp/connect'
const manual = '/settings?tab=whatsapp#manual-token-connect'
const guide = 'https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/implementation'
const modes = [
  { id: 'new', icon: Phone, title: 'New number', description: 'Register an unused phone number for the WhatsApp Business Platform.' },
  { id: 'app', icon: MessageCircle, title: 'WhatsApp Business app', description: 'Connect your existing mobile business account using Meta’s coexistence flow.' },
  { id: 'move', icon: ArrowLeftRight, title: 'Move from another provider', description: 'Transfer an API number currently managed by a provider.' },
] as const
type Mode = typeof modes[number]['id']
type Settings = { appId: string; configId: string; catalogConfigId: string; secretReady: boolean; version: string }
type Review = { number: string; name?: string; replacesSender: boolean; needsPin: boolean }
type Assets = { waba_id?: string; phone_number_id?: string }
type SDK = {
  init: (options: Record<string, unknown>) => void
  login: (callback: (response: {authResponse?: {code?: string}}) => void, options: Record<string, unknown>) => void
}
function facebook() { return (window as Window & { FB?: SDK }).FB }

async function submit(body: object) {
  const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'The workspace could not complete this step.')
  return result
}

export function WhatsAppConnect({ onDirectory }: { onDirectory?: () => void }) {
  const [folders,setFolders] = useState<string[]>(["Home"])
  const [folder,setFolder] = useState("Home")
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(1)
  const [mode, setMode] = useState<Mode | null>(null)
  const [catalog, setCatalog] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [sdkReady, setSdkReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [review, setReview] = useState<Review | null>(null)
  const [pin, setPin] = useState('')
  const session = useRef<AbortController | null>(null)
  const https = typeof window !== 'undefined' && window.location.protocol === 'https:'
  const secureSite = process.env.NEXT_PUBLIC_SITE_URL?.startsWith('https://') ? process.env.NEXT_PUBLIC_SITE_URL : null
  const configId = catalog ? settings?.catalogConfigId : settings?.configId
  const configured = Boolean(settings?.appId && settings?.secretReady && configId)
  useEffect(() => {
    if (!open) return
    const abort = new AbortController()
    fetch(endpoint, { cache: 'no-store', signal: abort.signal }).then(async res => {
      if (!res.ok) throw new Error()
      const data = await res.json(); setSettings(data); setFolders(data.folders ?? ["Home"])
    }).catch(() => { if (!abort.signal.aborted) setMessage('Could not load Meta settings. Close and reopen to retry.') })
    return () => { abort.abort(); session.current?.abort() }
  }, [open])

  function begin() {
    setFolder("Home"); setStep(1); setMode(null); setCatalog(false); setPin(''); setReview(null); setMessage(''); setBusy(false); setSettings(null); setOpen(true)
  }

  function launch() {
    const sdk = facebook()
    if (!sdk || !settings || !configId || !mode || busy) return
    session.current?.abort()
    const run = new AbortController()
    session.current = run
    setBusy(true); setMessage('')
    let code = ''
    let assets: Assets | undefined
    let finish = ''
    let exchanging = false
    const timer = window.setTimeout(() => fail('Facebook signup timed out. Close its window and try again.'), 10 * 60_000)
    run.signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
    function fail(reason: string) {
      if (run.signal.aborted) return
      run.abort(); setBusy(false); setMessage(reason)
    }
    async function exchange() {
      if (!code || !assets?.waba_id || exchanging || run.signal.aborted) return
      exchanging = true
      try {
        const result = await submit({ action: 'exchange', folder, code, waba: assets.waba_id, phoneId: assets.phone_number_id, finish })
        if (!run.signal.aborted) { setReview(result); setBusy(false); run.abort() }
      } catch (error) { fail(error instanceof Error ? error.message : 'Facebook authorization failed.') }
    }
    window.addEventListener('message', event => {
      if (!['https://www.facebook.com', 'https://web.facebook.com', 'https://business.facebook.com'].includes(event.origin)) return
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
        if (data?.type !== 'WA_EMBEDDED_SIGNUP') return
        if (data.event === 'CANCEL' || data.event === 'ERROR') return fail('Facebook signup did not finish. You can try again.')
        if (data.event === 'FINISH_ONLY_WABA') return fail('Select a business phone number in Facebook to finish connecting.')
        if (!['FINISH', 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', 'FINISH_GRANT_ONLY_API_ACCESS'].includes(data.event)) return
        assets = data.data; finish = data.event; void exchange()
      } catch { /* The SDK also sends unrelated messages. */ }
    }, { signal: run.signal })
    try {
      sdk.login(response => {
        if (run.signal.aborted) return
        code = response.authResponse?.code ?? ''
        if (!code) return fail('Facebook did not return an authorization code. Reopen the popup and choose Finish.')
        void exchange()
      }, { config_id: configId, response_type: 'code', override_default_response_type: true,
        extras: { setup: {}, sessionInfoVersion: '3', ...(mode === 'app' ? { featureType: 'whatsapp_business_app_onboarding' } : {}) } })
    } catch { fail('The Facebook popup could not open. Allow popups for this site and try again.') }
  }

  async function confirm() {
    if (busy) return
    setBusy(true); setMessage('')
    try {
      await submit({ action: 'confirm', pin })
      setPin(''); window.location.assign('/whatsapp-numbers')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save the sender.'); setBusy(false) }
  }

  return <>
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">
        <Plus size={16}/> Add WhatsApp number <ChevronDown size={15}/>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={begin}>WhatsApp Connect</DropdownMenuItem>
        <DropdownMenuItem render={<Link href={manual}/>}>Manual Token Connect</DropdownMenuItem>
        {onDirectory && <DropdownMenuItem onClick={onDirectory}>Add directory entry</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={open} onOpenChange={value => { if (!value && !busy) setOpen(false) }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl" showCloseButton={!busy}>
        <DialogHeader><DialogTitle>Connect your WhatsApp number</DialogTitle>
          <DialogDescription>{review ? 'Review your business sender' : step === 1 ? 'Step 1 of 2 · Which number are you connecting?' : 'Step 2 of 2 · Choose catalog access'}</DialogDescription>
        </DialogHeader>
        {review ? <div className="space-y-4">
          <p className="rounded-xl border p-4"><strong>{review.number}</strong><br/>{review.name}</p>
          <p>This will use the number above for workspace messages and subscribe your Meta app to its business account.{review.replacesSender && ' It will replace your current workspace sender.'}</p>
          {review.needsPin && <label className="block">Six-digit registration PIN<input className="mt-1 block rounded border bg-background p-2" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))}/></label>}
        </div> : step === 1 ? <>
          <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="sr-only">Number type</legend>
            {modes.map(item => <Choice key={item.id} name="number-type" selected={mode === item.id} onSelect={() => setMode(item.id)} title={item.title} description={item.description} icon={item.icon}/>)}
          </fieldset>
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Folder size={16}/><label>Folder <select value={folder} onChange={e=>setFolder(e.target.value)}>{folders.map(f=><option key={f}>{f}</option>)}</select></label></div>
        </> : <>
          <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2"><legend className="sr-only">Catalog access</legend>
            <Choice name="catalog" selected={!catalog} onSelect={() => setCatalog(false)} title="Messaging only" description="Connect WhatsApp without requesting catalog access." icon={MessageCircle}/>
            <Choice name="catalog" selected={catalog} onSelect={() => setCatalog(true)} title="With a Meta catalog" description="Request access to a product catalog during Facebook signup." icon={Store}/>
          </fieldset>
          <p className="rounded-xl border bg-muted/40 p-3 text-sm">{mode === 'app' ? 'In Facebook, choose your existing WhatsApp Business app and approve the connection on your phone.' : mode === 'move' ? 'Select the existing business number in Meta. Confirm the transfer with your current provider before migrating a live number.' : 'Have the new number ready to receive Meta’s verification code.'}</p>
          {(!configured || !https) && <div className="space-y-1 rounded-xl border p-3 text-sm">
            <strong>Facebook signup setup</strong>
            <p>For local testing with an existing Cloud API number, connect using your Phone Number ID, WhatsApp Business Account ID and access token.</p>
            <Link href={manual} onClick={() => setOpen(false)} className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground">Connect with API credentials</Link>
            <p className="text-muted-foreground">A Meta App ID alone cannot connect a number. If the number is still in the WhatsApp Business phone app, complete Meta coexistence onboarding first.</p>
            {!https && <div className="space-y-2">
              <p>Facebook signup requires HTTPS. You are currently using the local HTTP address.</p>
              {secureSite && <a href={`${secureSite}/whatsapp-numbers`} className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground">Open secure WhatsApp connection</a>}
              <p className="text-muted-foreground">Sign in on the secure page, then open WhatsApp Connect again. The HTTPS domain must be allowed in your Meta app.</p>
            </div>}
            {settings && !configured && <p>The platform owner must configure {[
              !settings.appId && 'the Meta App ID', !settings.secretReady && 'the matching App Secret', !configId && (catalog ? 'a catalog-enabled configuration ID' : 'a WhatsApp Embedded Signup configuration ID'),
            ].filter(Boolean).join(', ')}.</p>}
            <a href={guide} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline"><BookOpen size={14}/> Meta setup guide</a>
          </div>}
          {configured && https && <Script src="https://connect.facebook.net/en_US/sdk.js" strategy="afterInteractive" onReady={() => {
            const sdk = facebook()
            if (sdk && settings) { sdk.init({ appId: settings.appId, version: settings.version, xfbml: false, autoLogAppEvents: false }); setSdkReady(true) }
          }} onError={() => setMessage('The Facebook SDK could not load. Check your network or use Manual Token Connect.')}/>}
        </>}
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        <DialogFooter>
          {busy && !review ? <Button variant="outline" onClick={() => { session.current?.abort(); setBusy(false); setMessage('Signup stopped. Close any open Facebook popup before retrying.') }}>Cancel signup</Button> :
            <Button variant="outline" disabled={busy} onClick={() => { setMessage(''); if (step === 2 && !review) setStep(1); else setOpen(false) }}>{step === 1 || review ? 'Cancel' : 'Back'}</Button>}
          {review ? <Button disabled={busy || (review.needsPin && pin.length !== 6)} onClick={confirm}>Use this sender</Button> :
            step === 1 ? <Button disabled={!mode} onClick={() => setStep(2)}>Next</Button> :
            <Button disabled={busy || !configured || !https || !sdkReady} onClick={launch}>{busy ? 'Waiting for Facebook…' : 'Continue with Facebook'}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}

function Choice({ name, selected, onSelect, title, description, icon: Icon }: {
  name: string; selected: boolean; onSelect: () => void; title: string; description: string; icon: typeof Phone
}) {
  return <label className={cn('relative flex cursor-pointer flex-col gap-3 rounded-xl border p-4 focus-within:ring-2 focus-within:ring-primary', selected && 'border-primary bg-primary/5')}>
    <input type="radio" name={name} checked={selected} onChange={onSelect} className="sr-only"/>
    <Icon className="size-5 text-primary"/>{selected && <CheckCircle2 aria-hidden className="absolute right-3 top-3 size-4 text-primary"/>}
    <strong className="text-sm">{title}</strong><span className="text-sm text-muted-foreground">{description}</span>
  </label>
}
