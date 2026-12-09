import { API_BASE_URL } from '../constants/config'
import apiClient from './apiClient'

const FOREST_AREAS_ENDPOINT = '/api/forest-areas'

function ensureApiConfigured() {
  if (!API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is not configured in the environment.')
  }
}

export async function fetchForestAreas(signal) {
  ensureApiConfigured()
  const response = await apiClient.get(FOREST_AREAS_ENDPOINT, { signal })
  return Array.isArray(response.data) ? response.data : []
}

export async function registerForestArea({ name, description, boundary }) {
  ensureApiConfigured()
  const response = await apiClient.post(FOREST_AREAS_ENDPOINT, {
    name,
    description: description || null,
    boundary,
  })
  return response.data
}

export async function updateForestArea(forestId, { name, description, boundary }) {
  ensureApiConfigured()
  if (!forestId) {
    throw new Error('Forest area ID is required for updating.')
  }
  const payload = { boundary }
  if (name !== undefined) {
    payload.name = name
  }
  if (description !== undefined) {
    payload.description = description || null
  }
  const response = await apiClient.put(
    `${FOREST_AREAS_ENDPOINT}/${encodeURIComponent(forestId)}`,
    payload
  )
  return response.data
}

export async function deleteForestArea(forestId) {
  ensureApiConfigured()
  if (!forestId) {
    throw new Error('Forest area ID is required for deletion.')
  }
  await apiClient.delete(`${FOREST_AREAS_ENDPOINT}/${encodeURIComponent(forestId)}`)
}
