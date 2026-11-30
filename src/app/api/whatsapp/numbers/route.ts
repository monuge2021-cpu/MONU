import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { canUseWhatsAppService } from '@/lib/service-access'
import { decrypt } from '@/lib/whatsapp/encryption'
import { verifyPhoneNumber } from '@/lib/whatsapp/meta-api'

type NumberRow = {
  folder: string; trashed: boolean; id: string; phone_number_id: string; display_phone_number: string; display_name: string | null; waba_id: string | null
  quality_rating: 'high' | 'medium' | 'low' | 'unknown'; messaging_limit: number; credits_allotted: number; credits_consumed: number
  is_active: boolean; last_synced_at: string | null; created_at: string
}

function clean(value: unknown, limit: number) { return typeof value === 'string' ? value.trim().slice(0, limit) : '' }
function numberPayload(row: NumberRow) { return { folder: row.folder, trashed: row.trashed, id: row.id, phoneNumberId: row.phone_number_id, displayPhoneNumber: row.display_phone_number, displayName: row.display_name, wabaId: row.waba_id, qualityRating: row.quality_rating, messagingLimit: row.messaging_limit, creditsAllotted: row.credits_allotted, creditsConsumed: row.credits_consumed, active: row.is_active, lastSyncedAt: row.last_synced_at, createdAt: row.created_at } }

export async function GET() {
  try {
    const supabase = await createClient(); const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { data: config } = await supabase.from('whatsapp_config').select('phone_number_id, waba_id, status, connected_at').eq('user_id', user.id).maybeSingle()
    if (config?.phone_number_id) {
      await supabase.from('whatsapp_number_registry').upsert({ user_id: user.id, phone_number_id: config.phone_number_id, display_phone_number: config.phone_number_id, display_name: 'Primary API number', waba_id: config.waba_id, is_active: config.status === 'connected', last_synced_at: config.connected_at ?? new Date().toISOString() }, { onConflict: 'user_id,phone_number_id', ignoreDuplicates: true })
    }
    const { data, error } = await supabase.from('whatsapp_number_registry').select('folder, trashed, id, phone_number_id, display_phone_number, display_name, waba_id, quality_rating, messaging_limit, credits_allotted, credits_consumed, is_active, last_synced_at, created_at').eq('user_id', user.id).order('created_at', { ascending: true })
    if (error) return NextResponse.json({ error: 'Could not load WhatsApp numbers.' }, { status: 500 })
    const { data: folders, error: folderError } = await supabase.from('whatsapp_number_folders').select('name').eq('user_id',user.id).order('name')
    if (folderError) return NextResponse.json({ error: 'Could not load folders.' }, {status:503})
    return NextResponse.json({ folders: ['Home', ...(folders ?? []).map(f => f.name)], primary: config?.phone_number_id, connected: config?.status === 'connected', numbers: (data ?? []).map((row) => numberPayload(row as NumberRow)) })
  } catch (error) { console.error('[whatsapp/numbers] GET failed:', error); return NextResponse.json({ error: 'Internal server error' }, { status: 500 }) }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient(); const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await request.json() as Record<string, unknown>
    if (body.action === 'folder') {
      const name = clean(body.name,80)
      if (!name || ['home','trash'].includes(name.toLowerCase())) return NextResponse.json({error:'Choose a unique folder name.'},{status:400})
      const {error} = await supabase.from('whatsapp_number_folders').insert({user_id:user.id,name})
      return error ? NextResponse.json({error:'Could not create folder. Check for a duplicate name.'},{status:409}) : NextResponse.json({name})
    }
    const phoneNumberId = clean(body.phone_number_id, 160); const displayPhoneNumber = clean(body.display_phone_number, 80); const displayName = clean(body.display_name, 160)
    const wabaId = clean(body.waba_id, 160); const limit = Number(body.messaging_limit)
    if (!phoneNumberId || !displayPhoneNumber) return NextResponse.json({ error: 'Phone Number ID and display number are required.' }, { status: 400 })
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000000) return NextResponse.json({ error: 'Enter a valid daily messaging limit.' }, { status: 400 })
    const { data, error } = await supabase.from('whatsapp_number_registry').insert({ user_id: user.id, phone_number_id: phoneNumberId, display_phone_number: displayPhoneNumber, display_name: displayName || null, waba_id: wabaId || null, messaging_limit: limit, is_active: body.active !== false }).select('folder, trashed, id, phone_number_id, display_phone_number, display_name, waba_id, quality_rating, messaging_limit, credits_allotted, credits_consumed, is_active, last_synced_at, created_at').single()
    if (error || !data) return NextResponse.json({ error: error?.code === '23505' ? 'This phone number is already in your workspace.' : 'Could not add WhatsApp number.' }, { status: error?.code === '23505' ? 409 : 500 })
    return NextResponse.json({ number: numberPayload(data as NumberRow) }, { status: 201 })
  } catch (error) { console.error('[whatsapp/numbers] POST failed:', error); return NextResponse.json({ error: 'Internal server error' }, { status: 500 }) }
}

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient(); const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await request.json() as Record<string, unknown>; const id = clean(body.id, 80)
    if (!id) return NextResponse.json({ error: 'WhatsApp number ID is required.' }, { status: 400 })
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (body.action === 'subscribe' || body.action === 'register') {
      if (!(await canUseWhatsAppService(supabase,user.id))) return NextResponse.json({error:'Workspace service is disabled.'},{status:403})
      const {data: row} = await supabase.from('whatsapp_number_registry').select('phone_number_id,is_active,trashed').eq('user_id',user.id).eq('id',id).maybeSingle()
      if (!row?.is_active || row.trashed) return NextResponse.json({error:'Choose an active number.'},{status:409})
      const {data: config} = await supabase.from('whatsapp_config').select('access_token,waba_id').eq('user_id',user.id).eq('phone_number_id',row.phone_number_id).maybeSingle()
      if (!config?.access_token) return NextResponse.json({error:'Connect this number with Meta first.'},{status:409})
      const register = body.action === 'register'
      const objectId = register ? row.phone_number_id : config.waba_id
      if (!/^\d+$/.test(objectId ?? '')) return NextResponse.json({error:'Check the configured Meta account ID.'},{status:400})
      if (register && (typeof body.pin !== 'string' || !/^\d{6}$/.test(body.pin))) return NextResponse.json({error:'Enter a six-digit registration PIN.'},{status:400})
      const response = await fetch('https://graph.facebook.com/v27.0/'+objectId+(register?'/register':'/subscribed_apps'),{
        method:'POST',redirect:'error',headers:{Authorization:'Bearer '+decrypt(config.access_token),'Content-Type':'application/json'},
        body: register ? JSON.stringify({messaging_product:'whatsapp',pin:body.pin}) : undefined,signal:AbortSignal.timeout(18000)
      })
      const result = await response.json()
      if (!response.ok || result.success !== true) return NextResponse.json({error:'Meta declined the request. Check number eligibility and app permissions.'},{status:502})
    }
    if (body.action === 'rename') {
      const name = clean(body.name,160)
      if (!name) return NextResponse.json({error:'Enter a display label.'},{status:400})
      update.display_name = name
    }
    if (body.action === 'credits') {
      const limit = body.limit
      if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 0 || limit > 2147483647) return NextResponse.json({error:'Enter a nonnegative whole credit limit.'},{status:400})
      update.credits_allotted = limit
    }
    if (body.action === 'folder') {
      const folder = clean(body.folder,80)
      if (folder !== 'Home') {
        const {data} = await supabase.from('whatsapp_number_folders').select('name').eq('user_id',user.id).eq('name',folder).maybeSingle()
        if (!data) return NextResponse.json({error:'Choose a workspace folder.'},{status:400})
      }
      update.folder = folder
    }
    if (body.action === 'trash' || body.action === 'restore') {
      const {data: current,error} = await supabase.from('whatsapp_config').select('phone_number_id').eq('user_id',user.id).maybeSingle()
      const {data: row} = await supabase.from('whatsapp_number_registry').select('phone_number_id').eq('user_id',user.id).eq('id',id).maybeSingle()
      if (error || !row || (body.action === 'trash' && current?.phone_number_id === row.phone_number_id)) return NextResponse.json({error:'Choose a different workspace sender before removing this number.'},{status:409})
      update.trashed = body.action === 'trash'
      update.is_active = false
    }
    if (body.active !== undefined) update.is_active = body.active === true
    if (body.action === 'sync') {
      const { data: stored } = await supabase.from('whatsapp_number_registry').select('phone_number_id').eq('id', id).eq('user_id', user.id).maybeSingle()
      const { data: config } = stored ? await supabase.from('whatsapp_config').select('access_token').eq('user_id', user.id).eq('phone_number_id', stored.phone_number_id).maybeSingle() : { data: null }
      if (!stored || !config?.access_token) return NextResponse.json({error:'Connect this number with Meta before syncing.'},{status:409})
      if (stored && config?.access_token) {
        try {
          const info = await verifyPhoneNumber({ phoneNumberId: stored.phone_number_id, accessToken: decrypt(config.access_token) })
          update.display_phone_number = info.display_phone_number
          update.display_name = info.verified_name ?? null
          update.quality_rating = ({green:'high', yellow:'medium', red:'low'} as Record<string,string>)[(info.quality_rating ?? '').toLowerCase()] ?? 'unknown'
        } catch (error) {
          return NextResponse.json({ error: `Meta sync failed: ${error instanceof Error ? error.message : 'unknown error'}` }, { status: 502 })
        }
      }
      update.last_synced_at = new Date().toISOString()
    }
    if (body.quality_rating !== undefined && ['high', 'medium', 'low', 'unknown'].includes(String(body.quality_rating))) update.quality_rating = body.quality_rating
    const { data, error } = await supabase.from('whatsapp_number_registry').update(update).eq('id', id).eq('user_id', user.id).select('folder, trashed, id, phone_number_id, display_phone_number, display_name, waba_id, quality_rating, messaging_limit, credits_allotted, credits_consumed, is_active, last_synced_at, created_at').maybeSingle()
    if (error || !data) return NextResponse.json({ error: 'WhatsApp number not found.' }, { status: 404 })
    // When the user toggles the primary configured number, stop or resume
    // sends throughout the application as well as updating the directory.
    if (body.active !== undefined) {
      const { error: configError } = await supabase.from('whatsapp_config').update({ status: data.is_active ? 'connected' : 'inactive', updated_at: new Date().toISOString() }).eq('user_id', user.id).eq('phone_number_id', data.phone_number_id)
      if (configError) console.warn('[whatsapp/numbers] primary status update failed:', configError.message)
    }
    return NextResponse.json({ number: numberPayload(data as NumberRow) })
  } catch (error) { console.error('[whatsapp/numbers] PATCH failed:', error); return NextResponse.json({ error: 'Internal server error' }, { status: 500 }) }
}
