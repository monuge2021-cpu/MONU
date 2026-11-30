import { expect, it, vi } from 'vitest'
import { createClient } from '@/lib/supabase/server'
import { canUseWhatsAppService } from '@/lib/service-access'
import { encrypt } from '@/lib/whatsapp/encryption'
import { sendTemplateMessage, sendTextMessage } from '@/lib/whatsapp/meta-api'
import { POST } from './route'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/service-access', () => ({ canUseWhatsAppService: vi.fn() }))
vi.mock('@/lib/whatsapp/meta-api', () => ({
  sendTemplateMessage: vi.fn(),
  sendTextMessage: vi.fn(),
}))

it('returns a recipient rejection without trying another number or changing the contact', async () => {
  const rows: Record<string, object> = {
    conversations: { contact: { id: 'contact', phone: '+1 (202) 555-0125' } },
    whatsapp_config: { phone_number_id: 'sender', access_token: encrypt('unit-test-token'), status: 'connected' },
  }
  const from = vi.fn((table: string) => {
    if (!rows[table]) throw new Error('Unexpected database access: ' + table)
    return {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: rows[table] }),
    }
  })
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: 'sender-test-user' } } }) },
    from,
  } as unknown as Awaited<ReturnType<typeof createClient>>)
  vi.mocked(canUseWhatsAppService).mockResolvedValue(true)
  vi.mocked(sendTemplateMessage).mockRejectedValue(new Error('131030 recipient not in allowed list'))

  const result = await POST(new Request('http://localhost/api/whatsapp/send', {
    method: 'POST',
    body: JSON.stringify({ conversation_id: 'conversation', message_type: 'template', template_name: 'hello_world' }),
  }))

  expect(result.status).toBe(502)
  expect((await result.json()).error).toContain('131030')
  expect(sendTemplateMessage).toHaveBeenCalledTimes(1)
  expect(sendTemplateMessage).toHaveBeenCalledWith(expect.objectContaining({ to: '12025550125' }))
  expect(sendTextMessage).not.toHaveBeenCalled()
  expect(from.mock.calls.map(([table]) => table)).toEqual(['conversations', 'whatsapp_config'])
})
