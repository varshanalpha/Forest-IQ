import { useCallback, useEffect, useState } from 'react'
import { fetchHealthStatus } from '../services/healthService'

export function useSystemHealth() {
  const [health, setHealth] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lastCheckedAt, setLastCheckedAt] = useState(null)

  const performHealthCheck = useCallback(async () => {
    try {
      const data = await fetchHealthStatus()
      setHealth(data)
      setError(null)
    } catch (err) {
      if (err?.data && typeof err.data === 'object' && 'api_status' in err.data) {
        setHealth(err.data)
        setError(null)
      } else {
        setHealth(null)
        setError(err?.message || 'Unable to reach backend API.')
      }
    } finally {
      setLastCheckedAt(new Date())
      setIsLoading(false)
    }
  }, [])

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    await performHealthCheck()
  }, [performHealthCheck])

  useEffect(() => {
    let active = true

    fetchHealthStatus()
      .then((data) => {
        if (!active) return
        setHealth(data)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        if (err?.data && typeof err.data === 'object' && 'api_status' in err.data) {
          setHealth(err.data)
          setError(null)
        } else {
          setHealth(null)
          setError(err?.message || 'Unable to reach backend API.')
        }
      })
      .finally(() => {
        if (!active) return
        setLastCheckedAt(new Date())
        setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  return {
    health,
    isLoading,
    error,
    lastCheckedAt,
    refresh,
  }
}
