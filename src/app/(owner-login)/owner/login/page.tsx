'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LockKeyhole, Loader2, ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function OwnerLoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setLoading(true)
    const supabase = createClient()
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) {
      setError('Incorrect email or password.')
      setLoading(false)
      return
    }

    const response = await fetch('/api/owner/session', { method: 'POST' })
    const body = await response.json() as { error?: string }
    if (!response.ok) {
      await supabase.auth.signOut()
      setError(body.error ?? 'Owner access could not be verified.')
      setLoading(false)
      return
    }
    router.replace('/owner')
    router.refresh()
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <Card className="w-full max-w-md border-slate-700 bg-slate-900">
        <CardHeader className="space-y-3 text-center"><div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-violet-600"><ShieldCheck className="size-6 text-white" /></div><div><CardTitle className="text-2xl text-white">Owner sign in</CardTitle><CardDescription className="mt-2 text-slate-400">Protected access to client and API usage reporting.</CardDescription></div></CardHeader>
        <CardContent><form onSubmit={submit} className="space-y-4"><div className="space-y-2"><Label className="text-slate-300" htmlFor="owner-email">Owner email</Label><Input id="owner-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="border-slate-700 bg-slate-800 text-white" /></div><div className="space-y-2"><Label className="text-slate-300" htmlFor="owner-password">Password</Label><Input id="owner-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required className="border-slate-700 bg-slate-800 text-white" /></div>{error && <p role="alert" className="rounded-md border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}<Button type="submit" disabled={loading} className="w-full bg-violet-600 text-white hover:bg-violet-700">{loading ? <><Loader2 className="size-4 animate-spin" />Checking access…</> : <><LockKeyhole className="size-4" />Sign in to owner console</>}</Button></form></CardContent>
      </Card>
    </main>
  )
}
