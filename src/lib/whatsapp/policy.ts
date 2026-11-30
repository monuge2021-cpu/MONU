/** Meta permits free-form replies only while the 24-hour customer-service
 * window is open. Templates remain the permitted route outside that window. */
const CUSTOMER_SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000

interface MessageQuery {
  select(columns: string): MessageQuery
  eq(column: string, value: string): MessageQuery
  order(column: string, options: { ascending: boolean }): MessageQuery
  limit(count: number): MessageQuery
  maybeSingle(): Promise<{
    data: { created_at: string } | null
    error: unknown
  }>
}

export interface WhatsAppPolicyClient {
  from(table: 'messages'): MessageQuery
}

export async function isCustomerServiceWindowOpen(
  db: WhatsAppPolicyClient,
  conversationId: string,
): Promise<boolean> {
  const { data, error } = await db
    .from('messages')
    .select('created_at')
    .eq('conversation_id', conversationId)
    .eq('sender_type', 'customer')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !data?.created_at) return false
  const lastCustomerMessageAt = Date.parse(data.created_at)
  return Number.isFinite(lastCustomerMessageAt)
    && Date.now() - lastCustomerMessageAt < CUSTOMER_SERVICE_WINDOW_MS
}
