import { useState, type ChangeEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../lib/sessionStore.tsx'
import { useProfiles } from '../lib/profileStore.tsx'
import { checkIngredients } from '../lib/api.ts'
import Disclaimer from '../components/Disclaimer.tsx'

export interface ManualEntryState {
  barcode: string
  reason: string
}

export default function ManualEntryPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { product, setLastResult } = useSession()
  const { activeProfile } = useProfiles()

  const state = location.state as ManualEntryState | null
  const reason = state?.reason
  const barcode = state?.barcode || product?.barcode || ''

  const [ingredients, setIngredients] = useState(product?.ingredients_text || '')
  const [traces, setTraces] = useState(product?.traces_statement || '')
  const [imagePreview, setImagePreview] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function handleImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setImagePreview(URL.createObjectURL(file))
  }

  async function runCheck() {
    setLoading(true)
    setError('')
    try {
      const result = await checkIngredients({
        ingredientsText: ingredients,
        tracesStatement: traces,
        barcode,
        profile: activeProfile
      })
      const usedProduct = {
        barcode,
        product_name: product?.product_name || 'Manually entered product',
        brand: product?.brand || '',
        ingredients_text: ingredients,
        traces_statement: traces,
        data_source: 'Manual entry'
      }
      setLastResult({ result, product: usedProduct, profile: activeProfile })
      navigate('/result')
    } catch (e) {
      setError('We could not check these ingredients. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Enter ingredients</h1>

      {reason && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
          {reason}
        </div>
      )}

      <div className="card space-y-3">
        <div>
          <label className="block text-sm font-semibold text-slate-700">
            Upload a photo of the ingredient label (optional)
          </label>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="mt-1 text-sm"
            onChange={handleImage}
          />
          <p className="text-xs text-slate-500 mt-1">
            Photo is kept on your device. Type or paste the printed ingredients below
            so SafeBite can check them.
          </p>
        </div>
        {imagePreview && (
          <img
            src={imagePreview}
            alt="Ingredient label"
            className="max-h-56 rounded-xl object-contain border border-slate-200"
          />
        )}
      </div>

      <div className="card space-y-3">
        <div>
          <label className="block text-sm font-semibold text-slate-700">
            Ingredient list
          </label>
          <textarea
            className="input mt-1 h-28"
            placeholder="e.g. wheat flour, sugar, whey, soy lecithin"
            value={ingredients}
            onChange={(e) => setIngredients(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-700">
            “Contains” / “May contain” statement (optional)
          </label>
          <input
            className="input mt-1"
            placeholder="e.g. May contain peanuts."
            value={traces}
            onChange={(e) => setTraces(e.target.value)}
          />
        </div>
        <button
          className="btn-primary w-full"
          disabled={!ingredients.trim() || loading}
          onClick={runCheck}
        >
          {loading ? 'Checking…' : 'Check allergens'}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      <Disclaimer />
    </div>
  )
}
