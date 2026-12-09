import { BrowserRouter } from 'react-router-dom'
import { ForestAreasProvider } from './context/ForestAreasContext'
import AppRoutes from './routes/AppRoutes'

export default function App() {
  return (
    <BrowserRouter>
      <ForestAreasProvider>
        <AppRoutes />
      </ForestAreasProvider>
    </BrowserRouter>
  )
}
