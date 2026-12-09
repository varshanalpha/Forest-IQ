import { useCallback, useEffect, useRef, useState } from 'react'
import {
  fetchForestAreas,
  registerForestArea,
} from '../services/forestAreaService'
import { validatePolygonGeometry } from '../utils/geoUtils'

const MIN_NAME_LENGTH = 2
const MAX_NAME_LENGTH = 150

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

export function useForestRegistration({ markPolygonRegistered }) {
  const isSubmittingRef = useRef(false)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [formValues, setFormValues] = useState({ name: '', description: '' })
  const [fieldErrors, setFieldErrors] = useState({ name: null })
  const [touchedFields, setTouchedFields] = useState({ name: false })
  const [submitError, setSubmitError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [registeredForests, setRegisteredForests] = useState([])
  const [registeredByDrawId, setRegisteredByDrawId] = useState({})
  const [lastSubmittedRecord, setLastSubmittedRecord] = useState(null)
  const [isLoadingSaved, setIsLoadingSaved] = useState(true)
  const [loadError, setLoadError] = useState(null)

  useEffect(() => {
    const controller = new AbortController()

    fetchForestAreas(controller.signal)
      .then((records) => {
        if (controller.signal.aborted) return

        const byId = {}
        for (const record of records) {
          if (record?.id) {
            byId[record.id] = record
          }
        }
        setRegisteredForests(records)
        setRegisteredByDrawId(byId)
        setLoadError(null)
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'CanceledError') return
        setLoadError(
          err?.message || 'Unable to load saved forest areas from the server.'
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingSaved(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [])

  const openModal = useCallback(
    (targetPolygon) => {
      if (!targetPolygon) return

      const validation = validatePolygonGeometry(targetPolygon.feature)
      if (!validation.isValid) {
        setSubmitError(validation.error)
        return
      }

      if (registeredByDrawId[targetPolygon.drawId]) {
        return
      }

      setFormValues({ name: '', description: '' })
      setFieldErrors({ name: null })
      setTouchedFields({ name: false })
      setSubmitError(null)
      setLastSubmittedRecord(null)
      setIsModalOpen(true)
    },
    [registeredByDrawId]
  )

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

  const handlePolygonsCleared = useCallback(() => {
    setRegisteredByDrawId({})
    setRegisteredForests([])
    setIsModalOpen(false)
    setLastSubmittedRecord(null)
    setSubmitError(null)
  }, [])

  const submitRegistration = useCallback(
    async (targetPolygon) => {
      if (isSubmittingRef.current || lastSubmittedRecord) {
        return false
      }

      if (!targetPolygon) {
        setSubmitError('No forest polygon boundary is currently selected.')
        return false
      }

      if (registeredByDrawId[targetPolygon.drawId]) {
        setSubmitError('This forest boundary has already been registered.')
        return false
      }

      const geometryValidation = validatePolygonGeometry(targetPolygon.feature)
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
        const trimmedName = formValues.name.trim()
        const trimmedDescription = formValues.description.trim()
        const oldDrawId = targetPolygon.drawId

        const savedRecord = await registerForestArea({
          name: trimmedName,
          description: trimmedDescription || null,
          boundary: targetPolygon.feature,
        })

        setRegisteredForests((prev) => [savedRecord, ...prev])
        setRegisteredByDrawId((prev) => ({
          ...prev,
          [savedRecord.id]: savedRecord,
        }))
        markPolygonRegistered?.(oldDrawId, savedRecord)
        setLastSubmittedRecord(savedRecord)
        return true
      } catch (err) {
        setSubmitError(
          err?.message || 'Unable to register forest area. Please try again.'
        )
        return false
      } finally {
        isSubmittingRef.current = false
        setIsSubmitting(false)
      }
    },
    [
      formValues.description,
      formValues.name,
      lastSubmittedRecord,
      markPolygonRegistered,
      registeredByDrawId,
    ]
  )

  return {
    isModalOpen,
    formValues,
    fieldErrors,
    submitError,
    isSubmitting,
    isLoadingSaved,
    loadError,
    registeredForests,
    registeredByDrawId,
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
