import { createHmac, timingSafeEqual } from 'crypto'

const MAX_AGE_SECONDS = 60 * 60 * 4

function secret() {
  const key = process.env.ENCRYPTION_KEY
  if (!key) throw new Error('ENCRYPTION_KEY is required for owner sessions.')
  return key
}

function sign(payload: string) {
  return createHmac('sha256', secret()).update(`owner-session:${payload}`).digest('base64url')
}

export function createOwnerSession(userId: string) {
  const payload = Buffer.from(JSON.stringify({ userId, exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

export function verifyOwnerSession(token: string | undefined, expectedUserId: string) {
  if (!token) return false
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return false
  const expected = sign(payload)
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { userId?: string; exp?: number }
    return parsed.userId === expectedUserId && typeof parsed.exp === 'number' && parsed.exp > Math.floor(Date.now() / 1000)
  } catch {
    return false
  }
}

export const OWNER_SESSION_COOKIE = 'wacrm_owner_session'
export const OWNER_SESSION_MAX_AGE = MAX_AGE_SECONDS
