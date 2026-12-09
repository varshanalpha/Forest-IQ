import { Navigate, Route, Routes } from 'react-router-dom'
import ForestAreaPage from '../pages/ForestAreaPage'
import FoundationStatusPage from '../pages/FoundationStatusPage'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ForestAreaPage />} />
      <Route path="/forest-areas" element={<ForestAreaPage />} />
      <Route path="/system-status" element={<FoundationStatusPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
