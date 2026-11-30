import { CheckCircle2, KeyRound, ShieldCheck, Webhook } from 'lucide-react'
import { WhatsAppConfig } from '@/components/settings/whatsapp-config'

const steps = [
  { icon: KeyRound, title: 'Add API credentials', description: 'Enter your own Meta Phone Number ID, WhatsApp Business Account ID, and access token.' },
  { icon: Webhook, title: 'Connect webhooks', description: 'Use the callback address shown below in your Meta app so incoming messages reach your inbox.' },
  { icon: ShieldCheck, title: 'Send responsibly', description: 'Only message contacts who have opted in. Outside the 24-hour support window, use an approved template.' },
]

export default function WorkspacePage() {
  return <div className="space-y-6"><div><p className="text-sm font-semibold text-primary">Your WhatsApp workspace</p><h1 className="mt-1 text-2xl font-bold text-foreground">Connect and manage your WhatsApp API</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">This workspace belongs only to your account. Connect your Meta WhatsApp Business API, then use Live Chat, Contacts, Campaigns, and Automation.</p></div>
    <div className="grid gap-3 md:grid-cols-3">{steps.map((step, index) => <div key={step.title} className="app-card p-4"><div className="flex items-center gap-3"><div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">{index + 1}</div><step.icon className="size-5 text-primary" /></div><h2 className="mt-4 font-semibold text-foreground">{step.title}</h2><p className="mt-1 text-sm text-muted-foreground">{step.description}</p></div>)}</div>
    <div className="flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-sm text-emerald-800 dark:text-emerald-100"><CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" /><p>Your WhatsApp credentials are encrypted at rest and never shared with other clients. This setup remains isolated to your workspace.</p></div>
    <WhatsAppConfig />
  </div>
}
