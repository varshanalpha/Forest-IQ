import { API_BASE_URL, API_V1_PREFIX } from '../constants/config'
import apiClient from './apiClient'

export async function fetchHealthStatus() {
  if (!API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is not configured in the environment.')
  }

  const response = await apiClient.get(`${API_V1_PREFIX}/health`)
  return response.data
}
