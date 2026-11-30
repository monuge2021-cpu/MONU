import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loadOwnerDashboard } from '@/lib/platform/owner-dashboard'
import { OwnerConsole } from '@/components/owner/owner-console'

export default async function OwnerDashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/owner/login')
  const [data, profileResult] = await Promise.all([
    loadOwnerDashboard(),
    supabase.from('profiles').select('full_name, email, role, created_at').eq('user_id', user.id).single(),
  ])
  return <OwnerConsole initialData={data} ownerId={user.id} ownerProfile={{ id: user.id, name: profileResult.data?.full_name ?? '', email: profileResult.data?.email ?? user.email ?? '', role: profileResult.data?.role ?? 'owner', joinedAt: profileResult.data?.created_at ?? user.created_at }} />
}
