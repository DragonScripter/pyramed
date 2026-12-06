import { apiFetch } from '../api'

async function readResponse(response) {
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(body?.message ?? body?.title ?? `Request failed (${response.status})`)
  }

  return body
}

export async function getStaffUsers() {
  return readResponse(await apiFetch('/api/users'))
}

export async function getRoles() {
  return readResponse(await apiFetch('/api/roles'))
}

export async function createStaffUser(payload) {
  return readResponse(await apiFetch('/api/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  }))
}

export async function updateStaffUserRole(id, roleId) {
  return readResponse(await apiFetch(`/api/users/${id}/role`, {
    method: 'PUT',
    body: JSON.stringify({ roleId }),
  }))
}

export async function updateStaffUserActive(id, isActive) {
  return readResponse(await apiFetch(`/api/users/${id}/active`, {
    method: 'PUT',
    body: JSON.stringify({ isActive }),
  }))
}
