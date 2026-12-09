import { useCallback, useMemo, useRef, useState } from 'react'
import { generateForestUuid } from '../utils/geoJsonUtils'
import { validatePolygonGeometry } from '../utils/geoUtils'

const MIN_NAME_LENGTH = 2
const MAX_NAME_LENGTH = 120

export function validateForestName(rawName) {
  const trimmed = (rawName || '').trim()
  if (!trimmed) {
    return 'Forest name is required.'
  }
  if (trimmed.length < MIN_NAME_LENGTH) {
    return `Forest name must be at least ${MIN_NAME_LENGTH} characters.`
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    return `Forest name must be ${MAX_NAME_LENGTH} characters or fewer.`
  }
  return null
}

export function useForestRegistration({ selectedPolygon, markPolygonRegistered }) {
  const isSubmittingRef = useRef(false)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [draftForestId, setDraftForestId] = useState('')
  const [formValues, setFormValues] = useState({ name: '', description: '' })
  const [fieldErrors, setFieldErrors] = useState({ name: null })
  const [touchedFields, setTouchedFields] = useState({ name: false })
  const [submitError, setSubmitError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [registeredForests, setRegisteredForests] = useState([])
  const [registeredByDrawId, setRegisteredByDrawId] = useState({})
  const [lastSubmittedRecord, setLastSubmittedRecord] = useState(null)

  const selectedRegisteredRecord = useMemo(() => {
    if (!selectedPolygon?.drawId) return null
    return registeredByDrawId[selectedPolygon.drawId] || null
  }, [registeredByDrawId, selectedPolygon])

  const openModal = useCallback(() => {
    if (!selectedPolygon) return

    const validation = validatePolygonGeometry(selectedPolygon.feature)
    if (!validation.isValid) {
      setSubmitError(validation.error)
      return
    }

    if (registeredByDrawId[selectedPolygon.drawId]) {
      return
    }

    setDraftForestId(generateForestUuid())
    setFormValues({ name: '', description: '' })
    setFieldErrors({ name: null })
    setTouchedFields({ name: false })
    setSubmitError(null)
    setLastSubmittedRecord(null)
    setIsModalOpen(true)
  }, [registeredByDrawId, selectedPolygon])

  const closeModal = useCallback(() => {
    if (isSubmittingRef.current) return
    setIsModalOpen(false)
    setSubmitError(null)
    setLastSubmittedRecord(null)
  }, [])

  const handleFieldChange = useCallback(
    (field, value) => {
      setFormValues((prev) => ({ ...prev, [field]: value }))
      setSubmitError(null)

      if (field === 'name' && touchedFields.name) {
        setFieldErrors((prev) => ({ ...prev, name: validateForestName(value) }))
      }
    },
    [touchedFields.name]
  )

  const handleFieldBlur = useCallback(
    (field) => {
      setTouchedFields((prev) => ({ ...prev, [field]: true }))
      if (field === 'name') {
        setFieldErrors((prev) => ({
          ...prev,
          name: validateForestName(formValues.name),
        }))
      }
    },
    [formValues.name]
  )

  /**
   * When a registered polygon's geometry is edited on the map, invalidate its
   * stale registration record so it transitions cleanly back to Draft status.
   */
  const handlePolygonUpdated = useCallback(
    (drawId) => {
      if (!drawId) return
      const existing = registeredByDrawId[drawId]
      if (!existing) return

      setRegisteredByDrawId((prev) => {
        if (!prev[drawId]) return prev
        const next = { ...prev }
        delete next[drawId]
        return next
      })
      setRegisteredForests((prev) =>
        prev.filter((record) => record.id !== existing.id)
      )
    },
    [registeredByDrawId]
  )

  /**
   * Remove registration records associated with deleted map polygons.
   */
  const handlePolygonsDeleted = useCallback(
    (deletedDrawIds) => {
      const idSet = deletedDrawIds instanceof Set ? deletedDrawIds : new Set(deletedDrawIds)
      if (idSet.size === 0) return

      const removedRecordIds = new Set()
      for (const [drawId, record] of Object.entries(registeredByDrawId)) {
        if (idSet.has(drawId)) {
          removedRecordIds.add(record.id)
        }
      }
      if (removedRecordIds.size === 0) return

      setRegisteredByDrawId((prev) => {
        const next = {}
        for (const [drawId, record] of Object.entries(prev)) {
          if (!idSet.has(drawId)) {
            next[drawId] = record
          }
        }
        return next
      })
      setRegisteredForests((prev) =>
        prev.filter((record) => !removedRecordIds.has(record.id))
      )
    },
    [registeredByDrawId]
  )

  /**
   * Clear all session registration records when all polygons are cleared from the map.
   */
  const handlePolygonsCleared = useCallback(() => {
    setRegisteredByDrawId({})
    setRegisteredForests([])
    setIsModalOpen(false)
    setLastSubmittedRecord(null)
    setSubmitError(null)
  }, [])

  const submitRegistration = useCallback(async () => {
    if (isSubmittingRef.current || lastSubmittedRecord) {
      return false
    }

    if (!selectedPolygon) {
      setSubmitError('No forest polygon boundary is currently selected.')
      return false
    }

    if (registeredByDrawId[selectedPolygon.drawId]) {
      setSubmitError('This forest boundary has already been registered.')
      return false
    }

    const geometryValidation = validatePolygonGeometry(selectedPolygon.feature)
    if (!geometryValidation.isValid) {
      setSubmitError(geometryValidation.error)
      return false
    }

    const nameError = validateForestName(formValues.name)
    setTouchedFields({ name: true })
    setFieldErrors({ name: nameError })

    if (nameError) {
      setSubmitError('Please fix the highlighted form error before saving.')
      return false
    }

    isSubmittingRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)

    try {
      await new Promise((resolve) => window.setTimeout(resolve, 220))

      const trimmedName = formValues.name.trim()
      const trimmedDescription = formValues.description.trim()
      const createdAt = new Date().toISOString()
      const forestId = draftForestId || generateForestUuid()

      const record = {
        id: forestId,
        name: trimmedName,
        description: trimmedDescription,
        boundary: {
          type: 'Feature',
          geometry: structuredClone(selectedPolygon.feature.geometry),
          properties: {
            ...selectedPolygon.feature.properties,
            forest_id: forestId,
            name: trimmedName,
            description: trimmedDescription,
            boundary_status: 'registered',
            created_at: createdAt,
          },
        },
        area_hectares: Number(selectedPolygon.metrics.areaHectares.toFixed(4)),
        area_sq_km: Number(selectedPolygon.metrics.areaSqKm.toFixed(6)),
        centroid: {
          longitude: Number(selectedPolygon.metrics.centroid.lng.toFixed(6)),
          latitude: Number(selectedPolygon.metrics.centroid.lat.toFixed(6)),
        },
        vertex_count: selectedPolygon.metrics.vertexCount,
        boundary_status: 'registered',
        created_at: createdAt,
      }

      setRegisteredForests((prev) => [...prev, record])
      setRegisteredByDrawId((prev) => ({
        ...prev,
        [selectedPolygon.drawId]: record,
      }))
      markPolygonRegistered?.(selectedPolygon.drawId, record)
      setLastSubmittedRecord(record)
      return true
    } catch {
      setSubmitError('Unable to register forest area. Please try again.')
      return false
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }, [
    draftForestId,
    formValues.description,
    formValues.name,
    lastSubmittedRecord,
    markPolygonRegistered,
    registeredByDrawId,
    selectedPolygon,
  ])

  return {
    isModalOpen,
    draftForestId,
    formValues,
    fieldErrors,
    submitError,
    isSubmitting,
    registeredForests,
    registeredByDrawId,
    selectedRegisteredRecord,
    lastSubmittedRecord,
    openModal,
    closeModal,
    handleFieldChange,
    handleFieldBlur,
    handlePolygonUpdated,
    handlePolygonsDeleted,
    handlePolygonsCleared,
    submitRegistration,
  }
}
