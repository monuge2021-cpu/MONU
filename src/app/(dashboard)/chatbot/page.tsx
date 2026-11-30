import { Bot, MessageSquareText, ShieldCheck } from 'lucide-react'
import { AiAssistantConfig } from '@/components/settings/ai-assistant-config'

const steps = [
  { icon: Bot, title: 'Choose a provider', description: 'Connect ChatGPT, Google Gemini, Claude, or any OpenAI-compatible AI provider.' },
  { icon: MessageSquareText, title: 'Set your assistant rules', description: 'Choose a model, give it your brand instructions, and define when to hand off to a person.' },
  { icon: ShieldCheck, title: 'Enable responsibly', description: 'Automatic replies require your consent and still follow WhatsApp’s 24-hour customer-service rule.' },
]

export default function ChatbotPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-primary">AI assistant</p>
        <h1 className="mt-1 text-2xl font-bold text-foreground">Build your WhatsApp chatbot</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Connect an AI provider, teach it how to represent your business, and choose when it can answer incoming WhatsApp messages.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {steps.map((step, index) => (
          <div key={step.title} className="app-card p-4">
            <div className="flex items-center gap-3"><div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">{index + 1}</div><step.icon className="size-5 text-primary" /></div>
            <h2 className="mt-4 font-semibold text-foreground">{step.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{step.description}</p>
          </div>
        ))}
      </div>
      <AiAssistantConfig />
    </div>
  )
}
