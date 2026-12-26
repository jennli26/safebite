import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="mx-auto max-w-md px-4 py-3 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-bold text-brand">
            <span className="text-xl">🛡️</span>
            <span>SafeBite</span>
          </Link>
          <nav className="flex items-center gap-3 text-sm">
            <Link
              to="/profile"
              className={pathname === '/profile' ? 'text-brand font-semibold' : 'text-slate-600'}
            >
              Profile
            </Link>
            <Link
              to="/admin"
              className={pathname === '/admin' ? 'text-brand font-semibold' : 'text-slate-600'}
            >
              Admin
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-5 space-y-5">{children}</main>
      <footer className="mx-auto w-full max-w-md px-4 py-6 text-center text-xs text-slate-400">
        SafeBite — a screening tool, not a guarantee of safety.
      </footer>
    </div>
  )
}
