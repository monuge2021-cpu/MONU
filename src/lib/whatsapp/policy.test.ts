import { describe, expect, it, vi, afterEach } from 'vitest'
import { isCustomerServiceWindowOpen } from './policy'

function fakeClient(createdAt: string | null) {
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => query,
    maybeSingle: async () => ({
      data: createdAt ? { created_at: createdAt } : null,
      error: null,
    }),
  }
  return { from: () => query }
}

describe('WhatsApp customer-service window', () => {
  afterEach(() => vi.useRealTimers())

  it('allows a free-form reply within 24 hours of a customer message', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-09T12:00:00Z'))
    const result = await isCustomerServiceWindowOpen(
      fakeClient('2026-11-08T12:00:01Z'),
      'conversation-id',
    )
    expect(result).toBe(true)
  })

  it('blocks a free-form reply once the 24-hour window has expired', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-09T12:00:00Z'))
    const result = await isCustomerServiceWindowOpen(
      fakeClient('2026-11-08T12:00:00Z'),
      'conversation-id',
    )
    expect(result).toBe(false)
  })

  it('fails closed when no customer message exists', async () => {
    await expect(
      isCustomerServiceWindowOpen(fakeClient(null), 'conversation-id'),
    ).resolves.toBe(false)
  })
})
