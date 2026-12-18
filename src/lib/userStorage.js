import { supabase } from './supabase'

const API_BASE = 'https://storage.64-130-34-143.sslip.io/api/v1/storage'

async function request(path, options = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Not signed in')

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(options.headers || {}),
    },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error || `Storage request failed (${response.status})`)
  }
  if (response.status === 204) return null
  return response
}

export async function storageQuota() {
  return (await request('/quota')).json()
}

export async function listStoredObjects() {
  return (await request('/objects')).json()
}

export async function putStoredObject(path, value) {
  const body = typeof value === 'string' ? value : JSON.stringify(value)
  return (await request(`/objects/${encodePath(path)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body,
  })).json()
}

export async function getStoredObject(path) {
  const response = await request(`/objects/${encodePath(path)}`)
  return response.text()
}

export async function deleteStoredObject(path) {
  await request(`/objects/${encodePath(path)}`, { method: 'DELETE' })
}

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/')
}
