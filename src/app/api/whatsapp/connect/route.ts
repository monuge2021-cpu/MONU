import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { encrypt, decrypt } from '@/lib/whatsapp/encryption'
import { canUseWhatsAppService } from '@/lib/service-access'

const version = 'v27.0'
const graph = 'https://graph.facebook.com/' + version
const pendingCookie = 'wa_meta_signup'
const cookiePath = '/api/whatsapp/connect'
const lifetime = 600
const validId = (value: unknown): value is string => typeof value === 'string' && /^\d{5,30}$/.test(value)
const error = (message: string, status: number) => NextResponse.json({ error: message }, { status })

function settings() {
  return {
    appId: process.env.META_APP_ID ?? '',
    configId: process.env.META_EMBEDDED_SIGNUP_CONFIG_ID ?? '',
    catalogConfigId: process.env.META_EMBEDDED_SIGNUP_CATALOG_CONFIG_ID ?? '',
    secretReady: /^[a-f\d]{32}$/i.test(process.env.META_APP_SECRET ?? ''),
    version,
  }
}

export async function GET() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return error('Sign in to connect WhatsApp.', 401)
  const {data,error: folderError} = await db.from('whatsapp_number_folders').select('name').eq('user_id',user.id).order('name')
  if (folderError) return error('Could not load the workspace folders.',503)
  return NextResponse.json({...settings(),folders:['Home',...(data ?? []).map(row=>row.name)]}, { headers: { 'Cache-Control': 'private, no-store' } })
}

interface Phone {
  id: string
  display_phone_number: string
  verified_name?: string
  quality_rating?: string
  status?: string
  is_on_biz_app?: boolean
}

interface Pending {
  purpose: 'wa-signup'
  user: string
  expires: number
  token: string
  waba: string
  phone: Phone
  coexistence: boolean
  folder: string
  priorSender: string | null
}

class MetaFailure extends Error {}
async function meta<T>(url: URL, options: RequestInit, operation: string): Promise<T> {
  const res = await fetch(url, { ...options, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(18000) })
  const body = await res.json()
  if (!res.ok || body.error) {
    const code = typeof body.error?.code === 'number' ? ' (Meta ' + body.error.code + ')' : ''
    throw new MetaFailure(operation + ' failed' + code + '. Check the selected business account and app permissions.')
  }
  return body as T
}

async function selectPhone(waba: string, phoneId: string | undefined, token: string) {
  const url = new URL(graph + '/' + waba + '/phone_numbers')
  url.searchParams.set('fields', 'id,display_phone_number,verified_name,quality_rating,status,is_on_biz_app')
  url.searchParams.set('limit', '100')
  const headers = { Authorization: 'Bearer ' + token }
  // A coexistence finish may omit the phone ID. Only infer it if the account has exactly one number.
  for (let page = 0; page < 100; page++) {
    const result = await meta<{data: Phone[], paging?: { next?: string, cursors?: {after?: string} }}>(url, { headers }, 'Phone lookup')
    if (!Array.isArray(result.data)) break
    if (!phoneId) {
      if (result.data.length === 1 && !result.paging?.next) return result.data[0]
      throw new MetaFailure('Meta returned multiple numbers or no number. Use Manual Token Connect to select the exact Phone Number ID.')
    }
    const match = result.data.find(phone => phone.id === phoneId)
    if (match) return match
    if (!result.paging?.next || !result.paging.cursors?.after) break
    url.searchParams.set('after', result.paging.cursors.after)
  }
  throw new MetaFailure('The authorized business account does not contain the selected phone number.')
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin')
  if (!origin || new URL(origin).host !== req.headers.get('host') || !req.headers.get('content-type')?.startsWith('application/json')) {
    return error('Open this connection from your signed-in workspace.', 403)
  }
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return error('Sign in to connect WhatsApp.', 401)
  if (!(await canUseWhatsAppService(db, user.id))) return error('WhatsApp service is disabled for this workspace.', 403)
  try {
    const input = await req.json()
    const { data: current, error: readError } = await db.from('whatsapp_config')
      .select('phone_number_id').eq('user_id', user.id).maybeSingle()
    if (readError) return error('Could not read the current sender.', 503)
    if (input.action === 'exchange') {
      const folder = input.folder ?? 'Home'
      if (folder !== 'Home') {
        if (typeof folder !== 'string' || folder.length > 80) return error('Invalid folder.',400)
        const {data} = await db.from('whatsapp_number_folders').select('name').eq('user_id',user.id).eq('name',folder).maybeSingle()
        if (!data) return error('Choose a workspace folder.',400)
      }
      const env = settings()
      if (!validId(env.appId) || !env.secretReady || !(validId(env.configId) || validId(env.catalogConfigId))) return error('Meta Embedded Signup needs platform configuration.', 503)
      if (typeof input.code !== 'string' || !input.code || input.code.length > 8192 || !validId(input.waba) || (input.phoneId != null && !validId(input.phoneId))) return error('Meta did not return complete signup details.', 400)
      const url = new URL(graph + '/oauth/access_token')
      url.searchParams.set('client_id', env.appId)
      url.searchParams.set('client_secret', process.env.META_APP_SECRET!)
      url.searchParams.set('code', input.code)
      const result = await meta<{access_token: string}>(url, {}, 'Facebook authorization')
      if (!result.access_token) return error('Meta did not issue a business token.', 502)
      const phone = await selectPhone(input.waba, input.phoneId, result.access_token)
      if (!validId(phone.id) || !phone.display_phone_number) return error('Meta did not return a display number.', 502)
      const coexistence = phone.is_on_biz_app === true || input.finish === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
      const pending: Pending = { purpose: 'wa-signup', folder, user: user.id, expires: Date.now() + lifetime * 1000,
        token: result.access_token, waba: input.waba, phone, coexistence, priorSender: current?.phone_number_id ?? null }
      const response = NextResponse.json({ number: phone.display_phone_number, name: phone.verified_name,
        replacesSender: Boolean(current && current.phone_number_id !== phone.id), needsPin: !coexistence && phone.status !== 'CONNECTED' })
      response.cookies.set(pendingCookie, encrypt(JSON.stringify(pending)), { httpOnly: true, secure: true, sameSite: 'strict', maxAge: lifetime, path: cookiePath })
      return response
    }
    if (input.action !== 'confirm') return error('Unknown signup action.', 400)
    const sealed = req.cookies.get(pendingCookie)?.value
    let pending: Pending
    try {
      if (sealed?.split(':').length !== 3) throw new Error()
      pending = JSON.parse(decrypt(sealed))
      if (pending.purpose !== 'wa-signup' || pending.user !== user.id || pending.expires < Date.now()) throw new Error()
    } catch { return error('The signup session expired. Start WhatsApp Connect again.', 409) }
    if ((current?.phone_number_id ?? null) !== pending.priorSender && current?.phone_number_id !== pending.phone.id) return error('Your sender changed during signup. Reopen the wizard to review it.', 409)
    const headers = { Authorization: 'Bearer ' + pending.token, 'Content-Type': 'application/json' }
    if (!pending.coexistence && pending.phone.status !== 'CONNECTED') {
      if (typeof input.pin !== 'string' || !/^\d{6}$/.test(input.pin)) return error('Enter the six-digit registration PIN.', 400)
      await meta(new URL(graph + '/' + pending.phone.id + '/register'), { method: 'POST', headers, body: JSON.stringify({ messaging_product: 'whatsapp', pin: input.pin }) }, 'Phone registration')
    }
    await meta(new URL(graph + '/' + pending.waba + '/subscribed_apps'), { method: 'POST', headers }, 'Webhook subscription')
    const now = new Date().toISOString()
    const { error: saved } = await db.from('whatsapp_config').upsert({
      user_id: user.id, phone_number_id: pending.phone.id, waba_id: pending.waba,
      access_token: encrypt(pending.token), status: 'connected', connected_at: now, updated_at: now,
    }, { onConflict: 'user_id', defaultToNull: false })
    if (saved) return error('Meta authorized the number, but the workspace could not save it. Retry confirmation.', 503)
    const quality = ({ GREEN: 'high', YELLOW: 'medium', RED: 'low' } as Record<string,string>)[pending.phone.quality_rating ?? ''] ?? 'unknown'
    const { error: directoryError } = await db.from('whatsapp_number_registry').upsert({
      user_id: user.id, phone_number_id: pending.phone.id, display_phone_number: pending.phone.display_phone_number,
      trashed: false, folder: pending.folder ?? "Home", display_name: pending.phone.verified_name, waba_id: pending.waba, is_active: true, quality_rating: quality, last_synced_at: now,
    }, { onConflict: 'user_id,phone_number_id', defaultToNull: false })
    if (directoryError) return error('The sender was saved. Retry confirmation to finish updating its directory entry.', 503)
    const response = NextResponse.json({ connected: true })
    response.cookies.set(pendingCookie, '', { path: cookiePath, maxAge: 0, secure: true, httpOnly: true })
    return response
  } catch (err) {
    return error(err instanceof MetaFailure ? err.message : 'Could not complete Meta signup. Retry or use Manual Token Connect.', 502)
  }
}
