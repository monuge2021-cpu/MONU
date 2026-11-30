import { describe, expect, it } from 'vitest'
import { isSafeCustomAiEndpoint } from './assistant'

describe('custom AI endpoint safety', () => {
  it('accepts a public HTTPS chat-completions endpoint', () => {
    expect(isSafeCustomAiEndpoint('https://api.example.com/v1/chat/completions')).toBe(true)
  })

  it('rejects local, private, and non-HTTPS destinations', () => {
    expect(isSafeCustomAiEndpoint('http://api.example.com/v1/chat/completions')).toBe(false)
    expect(isSafeCustomAiEndpoint('https://localhost/v1/chat/completions')).toBe(false)
    expect(isSafeCustomAiEndpoint('https://127.0.0.1/v1/chat/completions')).toBe(false)
    expect(isSafeCustomAiEndpoint('https://192.168.1.5/v1/chat/completions')).toBe(false)
    expect(isSafeCustomAiEndpoint('https://172.20.0.3/v1/chat/completions')).toBe(false)
  })
})
