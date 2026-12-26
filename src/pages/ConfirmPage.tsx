import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../lib/sessionStore.tsx'
import { useProfiles } from '../lib/profileStore.tsx'
import { normalizeText } from '../lib/matcher.ts'
import { confirmCheck } from '../lib/api.ts'

export default function ConfirmPage() {
  const navigate = useNavigate()
  const { product, setLastResult } = useSession()
  const { activeProfile } = useProfiles()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!product) navigate('/scan', { replace: true })
  }, [product, navigate])

  if (!product) return null

  const hasIngredients = normalizeText(product.ingredients_text).length > 0
  const hasStatement = normalizeText(product.allergen_statement).length > 0
  const ingredientDataMissing = !hasIngredients && !hasStatement

  async function runCheck() {
    if (!product) return
    setLoading(true)
    setError('')
    try {
      const result = await confirmCheck({
        barcode: product.barcode,
        profile: activeProfile
      })
      setLastResult({ result, product, profile: activeProfile })
      navigate('/result')
    } catch (e) {
      setError('We could not check this product. Please try again or enter ingredients manually.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">We found this product</h1>

      <div className="card space-y-3">
        {product.image_url && (
          <img
            src={product.image_url}
            alt={product.product_name}
            className="mx-auto max-h-48 rounded-xl object-contain"
          />
        )}
        <dl className="space-y-2 text-sm">
          <Row label="Product" value={product.product_name} />
          <Row label="Brand" value={product.brand} />
          <Row label="Barcode" value={product.barcode} />
          {product.last_updated && <Row label="Last updated" value={product.last_updated} />}
        </dl>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Ingredients
          </p>
          {hasIngredients ? (
            <p className="text-sm text-slate-800">{product.ingredients_text}</p>
          ) : (
            <p className="text-sm text-slate-500 italic">Not available in database.</p>
          )}
        </div>

        {hasStatement && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Allergen statement
            </p>
            <p className="text-sm text-slate-800">{product.allergen_statement}</p>
          </div>
        )}
        {product.traces_statement && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              May contain / traces
            </p>
            <p className="text-sm text-slate-800">{product.traces_statement}</p>
          </div>
        )}
      </div>

      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
        Please compare this with your package label. Ingredients may change.
      </div>

      {ingredientDataMissing ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-700">
            We found the product, but ingredient information is missing or incomplete.
          </p>
          <button className="btn-primary w-full" onClick={() => navigate('/manual')}>
            Enter ingredients manually
          </button>
          <button className="btn-secondary w-full" onClick={() => navigate('/scan')}>
            Search another product
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <button className="btn-primary w-full" onClick={runCheck} disabled={loading}>
            {loading ? 'Checking…' : '✅ Looks correct — check allergens'}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="btn-secondary w-full" onClick={() => navigate('/manual')}>
            Ingredients are different — enter manually
          </button>
          <button
            className="text-sm text-slate-500 underline w-full text-center pt-1"
            onClick={() => navigate('/scan')}
          >
            Scan another product
          </button>
        </div>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-right">{value}</dd>
    </div>
  )
}
