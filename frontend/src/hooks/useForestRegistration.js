import { useCallback, useMemo, useRef, useState } from 'react'
import { useForestAreas } from '../hooks/useForestAreas'
import { registerForestArea } from '../services/forestAreaService'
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
  const {
    registeredForests,
    isLoading: isLoadingSaved,
    loadError,
    addRegisteredForest,
  } = useForestAreas()

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [formValues, setFormValues] = useState({ name: '', description: '' })
  const [fieldErrors, setFieldErrors] = useState({ name: null })
  const [touchedFields, setTouchedFields] = useState({ name: false })
  const [submitError, setSubmitError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [localDraftDrawIds, setLocalDraftDrawIds] = useState(() => new Set())
  const [lastSubmittedRecord, setLastSubmittedRecord] = useState(null)

  const registeredByDrawId = useMemo(() => {
    const byId = {}
    for (const record of registeredForests) {
      if (record?.id && !localDraftDrawIds.has(record.id)) {
        byId[record.id] = record
      }
    }
    return byId
  }, [localDraftDrawIds, registeredForests])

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
      if (!drawId || !registeredByDrawId[drawId]) return

      setLocalDraftDrawIds((prev) => {
        if (prev.has(drawId)) return prev
        const next = new Set(prev)
        next.add(drawId)
        return next
      })
    },
    [registeredByDrawId]
  )

  const handlePolygonsDeleted = useCallback(
    (deletedDrawIds) => {
      const idSet = deletedDrawIds instanceof Set ? deletedDrawIds : new Set(deletedDrawIds)
      if (idSet.size === 0) return

      setLocalDraftDrawIds((prev) => {
        const next = new Set(prev)
        let changed = false
        for (const drawId of idSet) {
          if (registeredByDrawId[drawId] && !next.has(drawId)) {
            next.add(drawId)
            changed = true
          }
        }
        return changed ? next : prev
      })
    },
    [registeredByDrawId]
  )

  const handlePolygonsCleared = useCallback(() => {
    setLocalDraftDrawIds(
      new Set(registeredForests.map((record) => record?.id).filter(Boolean))
    )
    setIsModalOpen(false)
    setLastSubmittedRecord(null)
    setSubmitError(null)
  }, [registeredForests])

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

        setLocalDraftDrawIds((prev) => {
          if (!prev.has(oldDrawId) && !prev.has(savedRecord.id)) return prev
          const next = new Set(prev)
          next.delete(oldDrawId)
          next.delete(savedRecord.id)
          return next
        })
        addRegisteredForest(savedRecord)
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
      addRegisteredForest,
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
