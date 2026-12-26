import { createContext, useContext, useState, type ReactNode } from 'react'
import type { CheckedProduct, CheckResult, Product, Profile } from '../../shared/api-types.ts'

export interface LastResult {
  result: CheckResult
  product: CheckedProduct
  profile: Profile
}

interface SessionContextValue {
  product: Product | null
  setProduct: (product: Product | null) => void
  lastResult: LastResult | null
  setLastResult: (result: LastResult | null) => void
}

// Holds the in-progress check (scanned product + last result) across pages.
const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<Product | null>(null)
  const [lastResult, setLastResult] = useState<LastResult | null>(null)

  return (
    <SessionContext.Provider value={{ product, setProduct, lastResult, setLastResult }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used within SessionProvider')
  return ctx
}
