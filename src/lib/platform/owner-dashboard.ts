import { createAdminClient } from '@/lib/supabase/admin'

type ProfileRow = { user_id: string; full_name: string | null; email: string; created_at: string; service_status: 'active' | 'disabled'; service_disabled_at: string | null; owner_notes: string | null }
type ConfigRow = { user_id: string; status: 'connected' | 'disconnected'; connected_at: string | null }
type ConversationRow = { id: string; user_id: string }
type MessageRow = { conversation_id: string; sender_type: 'customer' | 'agent' | 'bot'; status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed'; created_at: string }
type ContactRow = { user_id: string; name: string | null; phone: string; email: string | null; company: string | null; created_at: string }

export type OwnerClientRow = {
  id: string; name: string; email: string; joinedAt: string
  apiStatus: 'connected' | 'not_connected'; connectedAt: string | null
  messagesLast30Days: number; lastActivityAt: string | null
  serviceStatus: 'active' | 'disabled'; serviceDisabledAt: string | null; ownerNotes: string | null
  contacts: Array<{ name: string | null; phone: string; email: string | null; company: string | null; createdAt: string }>
}

export type OwnerDashboardData = {
  totalClients: number; connectedClients: number; newClientsLast30Days: number
  messagesToday: number; messagesLast30Days: number; failedMessagesLast30Days: number
  clients: OwnerClientRow[]
  settings: { serviceName: string; supportEmail: string | null; maintenanceMode: boolean }
}

/** Loads cross-client reporting only after the caller has checked owner/admin role. */
export async function loadOwnerDashboard(): Promise<OwnerDashboardData> {
  const db = createAdminClient()
  const now = new Date()
  const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0)
  const thirtyDaysAgo = new Date(now); thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

  const [profilesRes, configsRes, conversationsRes, messagesRes, settingsRes, contactsRes] = await Promise.all([
    db.from('profiles').select('user_id, full_name, email, created_at, service_status, service_disabled_at, owner_notes').order('created_at', { ascending: false }).limit(10_000),
    db.from('whatsapp_config').select('user_id, status, connected_at').limit(10_000),
    db.from('conversations').select('id, user_id').limit(10_000),
    db.from('messages').select('conversation_id, sender_type, status, created_at').gte('created_at', thirtyDaysAgo.toISOString()).limit(50_000),
    db.from('platform_settings').select('service_name, support_email, maintenance_mode').eq('id', 1).maybeSingle(),
    db.from('contacts').select('user_id, name, phone, email, company, created_at').order('created_at', { ascending: false }).limit(50_000),
  ])
  for (const result of [profilesRes, configsRes, conversationsRes, messagesRes, settingsRes, contactsRes]) if (result.error) throw result.error

  const profiles = (profilesRes.data ?? []) as ProfileRow[]
  const configs = (configsRes.data ?? []) as ConfigRow[]
  const conversations = (conversationsRes.data ?? []) as ConversationRow[]
  const messages = (messagesRes.data ?? []) as MessageRow[]
  const contacts = (contactsRes.data ?? []) as ContactRow[]
  const configByUser = new Map(configs.map((config) => [config.user_id, config]))
  const ownerByConversation = new Map(conversations.map((conversation) => [conversation.id, conversation.user_id]))
  const usageByUser = new Map<string, { sent: number; lastActivityAt: string | null }>()
  const contactsByUser = new Map<string, OwnerClientRow['contacts']>()
  for (const contact of contacts) {
    const list = contactsByUser.get(contact.user_id) ?? []
    list.push({ name: contact.name, phone: contact.phone, email: contact.email, company: contact.company, createdAt: contact.created_at })
    contactsByUser.set(contact.user_id, list)
  }
  let messagesToday = 0; let messagesLast30Days = 0; let failedMessagesLast30Days = 0

  for (const message of messages) {
    const userId = ownerByConversation.get(message.conversation_id)
    if (!userId) continue
    const usage = usageByUser.get(userId) ?? { sent: 0, lastActivityAt: null }
    if (!usage.lastActivityAt || message.created_at > usage.lastActivityAt) usage.lastActivityAt = message.created_at
    if (message.sender_type === 'agent' || message.sender_type === 'bot') {
      usage.sent += 1; messagesLast30Days += 1
      if (new Date(message.created_at) >= todayStart) messagesToday += 1
      if (message.status === 'failed') failedMessagesLast30Days += 1
    }
    usageByUser.set(userId, usage)
  }

  const clients: OwnerClientRow[] = profiles.map((profile) => {
    const config = configByUser.get(profile.user_id)
    const usage = usageByUser.get(profile.user_id)
    return {
      id: profile.user_id, name: profile.full_name?.trim() || 'Unnamed client', email: profile.email, joinedAt: profile.created_at,
      apiStatus: config?.status === 'connected' ? 'connected' : 'not_connected', connectedAt: config?.connected_at ?? null,
      messagesLast30Days: usage?.sent ?? 0, lastActivityAt: usage?.lastActivityAt ?? null,
      serviceStatus: profile.service_status, serviceDisabledAt: profile.service_disabled_at, ownerNotes: profile.owner_notes,
      contacts: contactsByUser.get(profile.user_id) ?? [],
    }
  })

  return { totalClients: profiles.length, connectedClients: configs.filter((config) => config.status === 'connected').length,
    newClientsLast30Days: profiles.filter((profile) => new Date(profile.created_at) >= thirtyDaysAgo).length,
    messagesToday, messagesLast30Days, failedMessagesLast30Days, clients,
    settings: { serviceName: settingsRes.data?.service_name ?? 'WhatsApp CRM', supportEmail: settingsRes.data?.support_email ?? null, maintenanceMode: settingsRes.data?.maintenance_mode ?? false } }
}
