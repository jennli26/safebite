import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import BarcodeScanner from '../components/BarcodeScanner.tsx'
import { lookupBarcode, BARCODE_STATUS } from '../lib/api.ts'
import { useSession } from '../lib/sessionStore.tsx'
import type { ManualEntryState } from './ManualEntryPage.tsx'

export default function ScanPage() {
  const navigate = useNavigate()
  const { setProduct } = useSession()

  const [manualCode, setManualCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')

  const runLookup = useCallback(
    async (barcode: string) => {
      setLoading(true)
      setNotice('')
      const res = await lookupBarcode(barcode)
      setLoading(false)

      if (res.status === BARCODE_STATUS.FOUND) {
        setProduct(res.product)
        navigate('/confirm')
      } else if (res.status === BARCODE_STATUS.NOT_FOUND) {
        // Flow C — let the user fall back to label / manual entry.
        navigate('/manual', {
          state: {
            barcode,
            reason:
              res.message ||
              'Product not found in our database. Please scan the ingredient label or enter ingredients manually.'
          } satisfies ManualEntryState
        })
      } else {
        setNotice(
          res.message ||
            'Product lookup is temporarily unavailable. Please try again or enter ingredients manually.'
        )
      }
    },
    [navigate, setProduct]
  )

  // Auto-stop once we leave the scanning step.
  const [scanned, setScanned] = useState(false)
  const handleDetected = useCallback(
    (code: string) => {
      if (scanned) return
      setScanned(true)
      setManualCode(code)
      runLookup(code)
    },
    [scanned, runLookup]
  )

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Scan barcode</h1>
        <button className="text-sm text-slate-500" onClick={() => navigate('/')}>
          Cancel
        </button>
      </div>

      {!scanned && (
        <div className="card space-y-3">
          <BarcodeScanner photoOnly onDetected={handleDetected} />
          <p className="text-center text-sm text-slate-500">
            Take or upload a clear photo of the product barcode.
          </p>
        </div>
      )}

      <form
        className="card space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (manualCode.trim()) runLookup(manualCode.trim())
        }}
      >
        <label className="block text-sm font-semibold text-slate-700">
          Barcode (UPC / EAN / GTIN)
        </label>
        <input
          className="input"
          inputMode="numeric"
          placeholder="e.g. 012345678905"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
        />
        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? 'Looking up…' : 'Look up product'}
        </button>
        {notice && <p className="text-sm text-red-600">{notice}</p>}
      </form>

      <button
        className="text-sm text-slate-500 underline w-full text-center"
        onClick={() => navigate('/manual')}
      >
        Scan ingredient label instead
      </button>
    </div>
  )
}
