import { useEffect, useMemo, useState } from 'react'
import { allergenName } from '../lib/allergens.ts'
import {
  getDictionary,
  addDictionaryTerm,
  deleteDictionaryTerm,
  getAllergenReference
} from '../lib/api.ts'
import type { DictionaryTerm } from '../../shared/api-types.ts'

// Admin dictionary page (spec 9.6). The dictionary is now stored on the backend
// (allergen_terms). This page reads and edits it through the API.
export default function AdminPage() {
  const [terms, setTerms] = useState<DictionaryTerm[]>([])
  const [allergenOptions, setAllergenOptions] = useState<string[]>([])
  const [term, setTerm] = useState('')
  const [allergen, setAllergen] = useState('')
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const [ref, list] = await Promise.all([getAllergenReference(), getDictionary()])
        if (!active) return
        // Build the allergen dropdown from the reference allergens plus any
        // allergen id already present in the dictionary (e.g. custom ones).
        const ids = new Set(ref.allergens.map((a) => a.id))
        list.forEach((t) => ids.add(t.allergen_id))
        const options = [...ids]
        setAllergenOptions(options)
        setAllergen(options[0] || '')
        setTerms(list)
      } catch {
        if (active) setError('Could not load the dictionary. Is the backend running?')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const filtered = useMemo(() => {
    const f = filter.toLowerCase()
    return terms.filter(
      (e) => e.term.includes(f) || allergenName(e.allergen_id).toLowerCase().includes(f)
    )
  }, [terms, filter])

  async function addTerm() {
    const t = term.trim().toLowerCase()
    if (!t || !allergen) return
    if (terms.some((e) => e.term === t && e.allergen_id === allergen)) {
      setTerm('')
      return
    }
    setBusy(true)
    setError('')
    try {
      const created = await addDictionaryTerm({ term: t, allergenId: allergen })
      setTerms((prev) => [created, ...prev])
      setTerm('')
    } catch {
      setError('Could not add the term. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function removeTerm(id: string) {
    setBusy(true)
    setError('')
    try {
      await deleteDictionaryTerm(id)
      setTerms((prev) => prev.filter((e) => e.id !== id))
    } catch {
      setError('Could not remove the term. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Allergen dictionary (admin)</h1>
      <p className="text-sm text-slate-500">
        Maps hidden ingredient names to allergens. SafeBite keeps its own dictionary
        because product databases don’t consistently identify hidden allergen names.
      </p>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="card space-y-3">
        <h2 className="font-semibold">Add allergen term / synonym</h2>
        <input
          className="input"
          placeholder="Ingredient term, e.g. natamilk"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <select className="input" value={allergen} onChange={(e) => setAllergen(e.target.value)}>
          {allergenOptions.map((id) => (
            <option key={id} value={id}>
              {allergenName(id)}
            </option>
          ))}
        </select>
        <button className="btn-primary w-full" onClick={addTerm} disabled={busy || loading}>
          {busy ? 'Saving…' : 'Add mapping'}
        </button>
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">
            Dictionary {loading ? '' : `(${filtered.length})`}
          </h2>
          <input
            className="input max-w-[12rem]"
            placeholder="Filter…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500 sticky top-0 bg-white">
                <tr>
                  <th className="pb-1">Term</th>
                  <th className="pb-1">Allergen</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id} className="border-t border-slate-100">
                    <td className="py-1">{e.term}</td>
                    <td className="py-1">{allergenName(e.allergen_id)}</td>
                    <td className="py-1 text-right">
                      <button
                        className="text-red-600 hover:underline disabled:opacity-50"
                        onClick={() => removeTerm(e.id)}
                        disabled={busy}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
