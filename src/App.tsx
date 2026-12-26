import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout.tsx'
import { SessionProvider } from './lib/sessionStore.tsx'
import HomePage from './pages/HomePage.tsx'
import ScanPage from './pages/ScanPage.tsx'
import ConfirmPage from './pages/ConfirmPage.tsx'
import ResultPage from './pages/ResultPage.tsx'
import ProfilePage from './pages/ProfilePage.tsx'
import ManualEntryPage from './pages/ManualEntryPage.tsx'
import AdminPage from './pages/AdminPage.tsx'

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
