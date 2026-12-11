import { Navigate, Route, Routes } from 'react-router-dom'
import AnalysisPage from '../pages/AnalysisPage'
import ForestAnalysisWorkspacePage from '../pages/ForestAnalysisWorkspacePage'
import ForestAreaPage from '../pages/ForestAreaPage'
import FoundationStatusPage from '../pages/FoundationStatusPage'
import RegisteredAreasPage from '../pages/RegisteredAreasPage'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ForestAreaPage />} />
      <Route path="/forest-areas" element={<ForestAreaPage />} />
      <Route path="/registered-areas" element={<RegisteredAreasPage />} />
      <Route path="/analysis" element={<AnalysisPage />} />
      <Route path="/analysis/:forestId" element={<ForestAnalysisWorkspacePage />} />
      <Route path="/system-status" element={<FoundationStatusPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
