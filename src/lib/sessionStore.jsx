import { createContext, useContext, useState } from 'react'

// Holds the in-progress check (scanned product + last result) across pages.
const SessionContext = createContext(null)

export function SessionProvider({ children }) {
  const [product, setProduct] = useState(null)
  const [lastResult, setLastResult] = useState(null)

  return (
    <SessionContext.Provider value={{ product, setProduct, lastResult, setLastResult }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used within SessionProvider')
  return ctx
}
