import { useContext } from 'react'
import { ForestAreasContext } from '../context/forestAreasStore'

export function useForestAreas() {
  const ctx = useContext(ForestAreasContext)
  if (!ctx) {
    throw new Error('useForestAreas must be used within a ForestAreasProvider')
  }
  return ctx
}
