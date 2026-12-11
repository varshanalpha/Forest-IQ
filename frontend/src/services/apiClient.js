import axios from 'axios'
import { API_BASE_URL } from '../constants/config'

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error)
    }

    const message =
      error.response?.data?.detail ||
      error.response?.data?.message ||
      error.message ||
      'An unexpected network error occurred.'

    return Promise.reject({
      message,
      status: error.response?.status ?? null,
      data: error.response?.data ?? null,
    })
  }
)

export default apiClient
