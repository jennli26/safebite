import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../lib/sessionStore.tsx'
import Disclaimer from '../components/Disclaimer.tsx'
import { RESULT } from '../lib/matcher.ts'
import { allergenName } from '../lib/allergens.ts'
import type { ResultType } from '../../shared/api-types.ts'

const STYLES: Record<ResultType, { bg: string; soft: string; icon: string }> = {
  [RESULT.CONTAINS]: { bg: 'bg-red-600', soft: 'bg-red-50 border-red-200 text-red-900', icon: '⛔' },
  [RESULT.POSSIBLE]: { bg: 'bg-amber-500', soft: 'bg-amber-50 border-amber-200 text-amber-900', icon: '⚠️' },
  [RESULT.NONE]: { bg: 'bg-emerald-600', soft: 'bg-emerald-50 border-emerald-200 text-emerald-900', icon: '✅' },
  [RESULT.UNAVAILABLE]: { bg: 'bg-slate-500', soft: 'bg-slate-50 border-slate-200 text-slate-700', icon: 'ℹ️' }
}

export default function ResultPage() {
  const navigate = useNavigate()
  const { lastResult } = useSession()

  useEffect(() => {
    if (!lastResult) navigate('/', { replace: true })
  }, [lastResult, navigate])

  if (!lastResult) return null

  const { result, product, profile } = lastResult
  const style = STYLES[result.result] || STYLES[RESULT.UNAVAILABLE]

  return (
    <div className="space-y-5">
      <div className={`rounded-2xl text-white p-5 ${style.bg}`}>
        <div className="text-3xl">{style.icon}</div>
        <h1 className="text-2xl font-bold mt-1">{result.displayResult}</h1>
        <p className="mt-2 text-white/90 text-sm leading-relaxed">{result.message}</p>
      </div>

      {result.matchedAllergens.length > 0 && (
        <section className="card">
          <h2 className="font-semibold mb-2">Detected allergens</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="pb-1">Allergen</th>
                <th className="pb-1">Matched term</th>
                <th className="pb-1">Source</th>
              </tr>
            </thead>
            <tbody>
              {result.matchedAllergens.map((m, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="py-1 font-medium">{allergenName(m.allergen)}</td>
                  <td className="py-1">{m.matchedTerm}</td>
                  <td className="py-1 text-slate-500">
                    {m.source === 'allergen_statement' ? 'Contains statement' : 'Ingredients'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {result.warnings.length > 0 && (
        <section className={`rounded-xl border p-4 ${style.soft}`}>
          <h2 className="font-semibold mb-1">Cross-contact warnings</h2>
          <ul className="list-disc pl-5 text-sm space-y-1">
            {result.warnings.map((w, i) => (
              <li key={i}>{w.text}</li>
            ))}
          </ul>
        </section>
      )}

      {result.highlightedIngredients.length > 0 && (
        <section className="card">
          <h2 className="font-semibold mb-2">Ingredient list</h2>
          <p className="text-sm leading-relaxed">
            {result.highlightedIngredients.map((part, i) => (
              <span key={i}>
                <span
                  className={
                    part.allergen
                      ? 'rounded bg-red-100 px-1 font-semibold text-red-800'
                      : ''
                  }
                  title={part.allergen ? allergenName(part.allergen) : undefined}
                >
                  {part.text}
                </span>
                {i < result.highlightedIngredients.length - 1 ? ', ' : ''}
              </span>
            ))}
          </p>
        </section>
      )}

      <div className="card text-sm text-slate-600 space-y-1">
        <div className="flex justify-between">
          <span className="text-slate-500">Profile</span>
          <span className="font-medium">
            {profile.profile_name} ({profile.risk_level})
          </span>
        </div>
        {product && (
          <div className="flex justify-between">
            <span className="text-slate-500">Data source</span>
            <span className="font-medium">{product.data_source}</span>
          </div>
        )}
      </div>

      <Disclaimer />

      <div className="space-y-2">
        <button className="btn-primary w-full" onClick={() => navigate('/scan')}>
          Scan another product
        </button>
        <button className="btn-secondary w-full" onClick={() => navigate('/')}>
          Back to home
        </button>
      </div>
    </div>
  )
}
