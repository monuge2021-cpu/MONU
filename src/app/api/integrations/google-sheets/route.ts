import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { decrypt } from '@/lib/whatsapp/encryption'

type SheetsCredentials = { client_id?: string; client_secret?: string; refresh_token?: string }
type IntegrationRow = { encrypted_credentials: string | null; settings: { spreadsheet_id?: string; sheet_name?: string } | null }

function cleanText(value: unknown, maxLength: number) { return typeof value === 'string' ? value.trim().slice(0, maxLength) : '' }
function validSpreadsheetId(value: string) { return /^[a-zA-Z0-9-_]{20,200}$/.test(value) }
function validSheetName(value: string) { return /^[\w .-]{1,80}$/.test(value) }

async function loadConnection() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const { data, error } = await supabase.from('workspace_integrations').select('encrypted_credentials, settings').eq('user_id', user.id).eq('category', 'google_sheets').eq('provider', 'google_sheets').maybeSingle()
  if (error || !data) return { error: NextResponse.json({ error: 'Connect Google Sheets first.' }, { status: 400 }) }
  const row = data as IntegrationRow
  const spreadsheetId = cleanText(row.settings?.spreadsheet_id, 200)
  const sheetName = cleanText(row.settings?.sheet_name, 80) || 'Contacts'
  if (!validSpreadsheetId(spreadsheetId) || !validSheetName(sheetName) || !row.encrypted_credentials) return { error: NextResponse.json({ error: 'The saved Google Sheets settings are incomplete.' }, { status: 400 }) }
  try {
    const credentials = JSON.parse(decrypt(row.encrypted_credentials)) as SheetsCredentials
    if (!credentials.client_id || !credentials.client_secret || !credentials.refresh_token) throw new Error('missing credentials')
    return { supabase, user, spreadsheetId, sheetName, credentials }
  } catch {
    return { error: NextResponse.json({ error: 'Could not read the Google Sheets connection. Save it again to replace the credentials.' }, { status: 500 }) }
  }
}

async function accessToken(credentials: SheetsCredentials) {
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: credentials.client_id!, client_secret: credentials.client_secret!, refresh_token: credentials.refresh_token!, grant_type: 'refresh_token' }), cache: 'no-store' })
  const body = await response.json() as { access_token?: string; error_description?: string }
  if (!response.ok || !body.access_token) throw new Error(body.error_description || 'Google could not refresh the connection.')
  return body.access_token
}

async function sheetsRequest(url: string, token: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) }, cache: 'no-store' })
  if (!response.ok) {
    const raw = await response.text()
    throw new Error(`Google Sheets request failed (${response.status}): ${raw.slice(0, 180)}`)
  }
  return response.status === 204 ? null : response.json()
}

function range(sheet: string) { return encodeURIComponent(`${sheet}!A1`) }

export async function POST(request: Request) {
  const action = cleanText((await request.json().catch(() => ({})) as Record<string, unknown>).action, 40)
  const connection = await loadConnection()
  if ('error' in connection) return connection.error
  try {
    const token = await accessToken(connection.credentials)
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${connection.spreadsheetId}`
    if (action === 'export_contacts') {
      const { data: contacts, error } = await connection.supabase.from('contacts').select('name, phone, email, company, created_at').eq('user_id', connection.user.id).order('created_at', { ascending: false })
      if (error) throw new Error('Could not read contacts for export.')
      const values = [['Name', 'Phone', 'Email', 'Company', 'Created at'], ...(contacts ?? []).map((contact) => [contact.name ?? '', contact.phone ?? '', contact.email ?? '', contact.company ?? '', contact.created_at ?? ''])]
      await sheetsRequest(`${base}/values/${range(connection.sheetName)}:clear`, token, { method: 'POST', body: '{}' })
      await sheetsRequest(`${base}/values/${range(connection.sheetName)}?valueInputOption=USER_ENTERED`, token, { method: 'PUT', body: JSON.stringify({ values }) })
      await connection.supabase.from('workspace_integrations').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('user_id', connection.user.id).eq('category', 'google_sheets').eq('provider', 'google_sheets')
      return NextResponse.json({ success: true, message: `${contacts?.length ?? 0} contacts exported to Google Sheets.` })
    }
    if (action === 'export_report') {
      const [{ count: contacts }, { count: conversations }, { count: broadcasts }] = await Promise.all([
        connection.supabase.from('contacts').select('*', { count: 'exact', head: true }).eq('user_id', connection.user.id),
        connection.supabase.from('conversations').select('*', { count: 'exact', head: true }).eq('user_id', connection.user.id),
        connection.supabase.from('broadcasts').select('*', { count: 'exact', head: true }).eq('user_id', connection.user.id),
      ])
      const values = [['Metric', 'Value'], ['Contacts', String(contacts ?? 0)], ['Conversations', String(conversations ?? 0)], ['Campaigns', String(broadcasts ?? 0)], ['Generated at', new Date().toISOString()]]
      await sheetsRequest(`${base}/values/${encodeURIComponent(`${connection.sheetName}!H1`)}?valueInputOption=USER_ENTERED`, token, { method: 'PUT', body: JSON.stringify({ values }) })
      await connection.supabase.from('workspace_integrations').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('user_id', connection.user.id).eq('category', 'google_sheets').eq('provider', 'google_sheets')
      return NextResponse.json({ success: true, message: 'Workspace report exported to Google Sheets.' })
    }
    if (action === 'import_contacts') {
      const payload = await sheetsRequest(`${base}/values/${range(connection.sheetName)}`, token) as { values?: string[][] }
      const [headers = [], ...rows] = payload.values ?? []
      const map = Object.fromEntries(headers.map((header, index) => [header.trim().toLowerCase(), index]))
      const phoneIndex = map.phone
      if (phoneIndex === undefined) return NextResponse.json({ error: 'Your sheet needs a Phone column before contacts can be imported.' }, { status: 400 })
      const items = rows.map((row) => ({ phone: cleanText(row[phoneIndex], 80), name: cleanText(row[map.name], 240) || null, email: cleanText(row[map.email], 320) || null, company: cleanText(row[map.company], 240) || null })).filter((row) => row.phone)
      if (!items.length) return NextResponse.json({ error: 'No contact rows with a phone number were found.' }, { status: 400 })
      const phones = [...new Set(items.map((item) => item.phone))]
      const { data: existing } = await connection.supabase.from('contacts').select('phone').eq('user_id', connection.user.id).in('phone', phones)
      const existingPhones = new Set((existing ?? []).map((row) => row.phone))
      const newContacts = items.filter((item) => !existingPhones.has(item.phone)).map((item) => ({ ...item, user_id: connection.user.id }))
      if (newContacts.length) {
        const { error } = await connection.supabase.from('contacts').insert(newContacts)
        if (error) throw new Error('Could not import the contact rows.')
      }
      await connection.supabase.from('workspace_integrations').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('user_id', connection.user.id).eq('category', 'google_sheets').eq('provider', 'google_sheets')
      return NextResponse.json({ success: true, message: `${newContacts.length} new contacts imported. Existing phone numbers were skipped.` })
    }
    return NextResponse.json({ error: 'Choose a supported Google Sheets action.' }, { status: 400 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Google Sheets action failed.'
    await connection.supabase.from('workspace_integrations').update({ status: 'error', last_error: message.slice(0, 500) }).eq('user_id', connection.user.id).eq('category', 'google_sheets').eq('provider', 'google_sheets')
    return NextResponse.json({ error: 'Google Sheets action could not be completed. Check your OAuth connection and spreadsheet sharing permissions.' }, { status: 502 })
  }
}
