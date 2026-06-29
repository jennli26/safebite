import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import { SessionProvider } from './lib/sessionStore.jsx'
import HomePage from './pages/HomePage.jsx'
import ScanPage from './pages/ScanPage.jsx'
import ConfirmPage from './pages/ConfirmPage.jsx'
import ResultPage from './pages/ResultPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import ManualEntryPage from './pages/ManualEntryPage.jsx'
import AdminPage from './pages/AdminPage.jsx'

export default function App() {
  return (
    <SessionProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/confirm" element={<ConfirmPage />} />
          <Route path="/result" element={<ResultPage />} />
          <Route path="/manual" element={<ManualEntryPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </SessionProvider>
  )
}
