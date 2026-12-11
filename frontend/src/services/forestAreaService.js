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

export async function fetchForestSatelliteImages(
  forestId,
  { startDate, endDate, page = 1, pageSize = 20, signal } = {}
) {
  ensureApiConfigured()
  if (!forestId) {
    throw new Error('Forest area ID is required to fetch satellite observations.')
  }

  const params = {
    page,
    page_size: pageSize,
  }
  if (startDate) {
    params.start_date = startDate
  }
  if (endDate) {
    params.end_date = endDate
  }

  const response = await apiClient.get(
    `${FOREST_AREAS_ENDPOINT}/${encodeURIComponent(forestId)}/satellite-images`,
    {
      params,
      signal,
      timeout: 35000,
    }
  )
  return response.data
}

export async function fetchSatelliteImageVisualization(
  forestId,
  imageId,
  { signal } = {}
) {
  ensureApiConfigured()
  if (!forestId || !imageId) {
    throw new Error(
      'Forest area ID and Sentinel-2 image ID are required for visualization.'
    )
  }

  const response = await apiClient.get(
    `${FOREST_AREAS_ENDPOINT}/${encodeURIComponent(forestId)}/satellite-images/${encodeURIComponent(imageId)}/visualization`,
    {
      signal,
      timeout: 35000,
    }
  )
  const data = response.data
  if (
    data?.tile_url_template &&
    data.tile_url_template.startsWith('/')
  ) {
    const normalizedBase = API_BASE_URL.replace(/\/$/, '')
    return {
      ...data,
      tile_url_template: `${normalizedBase}${data.tile_url_template}`,
    }
  }
  return data
}
