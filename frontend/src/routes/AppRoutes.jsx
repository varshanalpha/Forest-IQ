import { Navigate, Route, Routes } from 'react-router-dom'
import ForestAreaPage from '../pages/ForestAreaPage'
import FoundationStatusPage from '../pages/FoundationStatusPage'
import RegisteredAreasPage from '../pages/RegisteredAreasPage'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ForestAreaPage />} />
      <Route path="/forest-areas" element={<ForestAreaPage />} />
      <Route path="/registered-areas" element={<RegisteredAreasPage />} />
      <Route path="/system-status" element={<FoundationStatusPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
