import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { ForestAreasContext } from './forestAreasStore'
import {
  deleteForestArea,
  fetchForestAreas,
  updateForestArea,
} from '../services/forestAreaService'

export function ForestAreasProvider({ children }) {
  const [registeredForests, setRegisteredForests] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [deletingIds, setDeletingIds] = useState(() => new Set())
  const [updatingIds, setUpdatingIds] = useState(() => new Set())

  const activeFetchControllerRef = useRef(null)
  const deletingIdsRef = useRef(new Set())
  const updatingIdsRef = useRef(new Set())

  const refreshForestAreas = useCallback(async () => {
    activeFetchControllerRef.current?.abort()
    const controller = new AbortController()
    activeFetchControllerRef.current = controller

    setIsLoading(true)
    setLoadError(null)

    try {
      const data = await fetchForestAreas(controller.signal)
      if (!controller.signal.aborted) {
        setRegisteredForests(data)
      }
      return data
    } catch (err) {
      if (
        controller.signal.aborted ||
        err?.name === 'CanceledError' ||
        err?.name === 'AbortError'
      ) {
        return null
      }
      setLoadError(
        err?.response?.data?.detail ||
          err?.message ||
          'Unable to load registered forest areas from the server.'
      )
      throw err
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false)
      }
    }
  }, [])

  const syncForestAreas = useCallback((signal) => {
    return fetchForestAreas(signal)
      .then((data) => {
        if (!signal?.aborted) {
          setRegisteredForests(data)
          setLoadError(null)
        }
        return data
      })
      .catch((err) => {
        if (
          signal?.aborted ||
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED' ||
          err?.name === 'AbortError'
        ) {
          return null
        }
        setLoadError(
          err?.response?.data?.detail ||
            err?.message ||
            'Unable to load registered forest areas from the server.'
        )
        return null
      })
      .finally(() => {
        if (!signal?.aborted) {
          setIsLoading(false)
        }
      })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    activeFetchControllerRef.current = controller

    syncForestAreas(controller.signal)

    return () => {
      controller.abort()
    }
  }, [syncForestAreas])

  const addRegisteredForest = useCallback((savedRecord) => {
    if (!savedRecord?.id) return
    setRegisteredForests((prev) => [
      savedRecord,
      ...prev.filter((item) => item.id !== savedRecord.id),
    ])
  }, [])

  const removeRegisteredForest = useCallback(async (forestId) => {
    if (!forestId) {
      throw new Error('Forest area ID is required.')
    }
    if (deletingIdsRef.current.has(forestId)) {
      throw new Error('Deletion for this forest area is already in progress.')
    }

    deletingIdsRef.current.add(forestId)
    setDeletingIds(new Set(deletingIdsRef.current))

    try {
      await deleteForestArea(forestId)
      setRegisteredForests((prev) =>
        prev.filter((record) => record.id !== forestId)
      )
      return true
    } finally {
      deletingIdsRef.current.delete(forestId)
      setDeletingIds(new Set(deletingIdsRef.current))
    }
  }, [])

  const updateRegisteredForest = useCallback(async (forestId, payload) => {
    if (!forestId) {
      throw new Error('Forest area ID is required.')
    }
    if (updatingIdsRef.current.has(forestId)) {
      throw new Error('Saving changes for this forest area is already in progress.')
    }

    updatingIdsRef.current.add(forestId)
    setUpdatingIds(new Set(updatingIdsRef.current))

    try {
      const updatedRecord = await updateForestArea(forestId, payload)
      setRegisteredForests((prev) => {
        const exists = prev.some((record) => record.id === updatedRecord.id)
        if (!exists) {
          return [updatedRecord, ...prev]
        }
        return prev.map((record) =>
          record.id === updatedRecord.id ? updatedRecord : record
        )
      })
      return updatedRecord
    } finally {
      updatingIdsRef.current.delete(forestId)
      setUpdatingIds(new Set(updatingIdsRef.current))
    }
  }, [])

  return (
    <ForestAreasContext.Provider
      value={{
        registeredForests,
        isLoading,
        loadError,
        deletingIds,
        updatingIds,
        refreshForestAreas,
        syncForestAreas,
        addRegisteredForest,
        updateRegisteredForest,
        removeRegisteredForest,
      }}
    >
      {children}
    </ForestAreasContext.Provider>
  )
}
