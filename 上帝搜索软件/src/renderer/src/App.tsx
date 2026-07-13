import { HashRouter, Routes, Route } from 'react-router-dom'
import SearchPage from './pages/SearchPage'
import SettingsPage from './pages/SettingsPage'
import { ThemeProvider } from './components/ThemeProvider'

function App() {
  return (
    <ThemeProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </HashRouter>
    </ThemeProvider>
  )
}

export default App
