import { useState } from 'react'
import { useProfiles, allProfileAllergies } from '../lib/profileStore.tsx'
import {
  MAJOR_ALLERGENS,
  SUGGESTED_CUSTOM_ALLERGENS,
  RISK_LEVELS,
  allergenName
} from '../lib/allergens.ts'

export default function ProfilePage() {
  const {
    profiles,
    activeProfile,
    activeId,
    setActiveId,
    addProfile,
    updateProfile,
    deleteProfile
  } = useProfiles()

  const [customInput, setCustomInput] = useState('')

  function toggleMajor(id: string) {
    const current = activeProfile.allergies || []
    const next = current.includes(id)
      ? current.filter((a) => a !== id)
      : [...current, id]
    updateProfile(activeProfile.id, { allergies: next })
  }

  function addCustom(value: string) {
    const v = value.trim().toLowerCase()
    if (!v) return
    const current = activeProfile.custom_allergies || []
    if (current.includes(v) || activeProfile.allergies.includes(v)) return
    updateProfile(activeProfile.id, { custom_allergies: [...current, v] })
    setCustomInput('')
  }

  function removeCustom(value: string) {
    updateProfile(activeProfile.id, {
      custom_allergies: (activeProfile.custom_allergies || []).filter((c) => c !== value)
    })
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Allergy profiles</h1>

      <div className="card space-y-3">
        <label className="block text-sm font-semibold text-slate-700">
          Active profile
        </label>
        <div className="flex gap-2">
          <select
            className="input"
            value={activeId}
            onChange={(e) => setActiveId(e.target.value)}
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.profile_name}
              </option>
            ))}
          </select>
          <button className="btn-secondary" onClick={() => addProfile('New profile')}>
            + Add
          </button>
        </div>
        <input
          className="input"
          value={activeProfile.profile_name}
          onChange={(e) => updateProfile(activeProfile.id, { profile_name: e.target.value })}
        />
        {profiles.length > 1 && (
          <button
            className="text-sm text-red-600 hover:underline"
            onClick={() => deleteProfile(activeProfile.id)}
          >
            Delete this profile
          </button>
        )}
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold">Major U.S. allergens</h2>
        <div className="grid grid-cols-1 gap-2">
          {MAJOR_ALLERGENS.map((a) => {
            const checked = (activeProfile.allergies || []).includes(a.id)
            return (
              <label
                key={a.id}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2 cursor-pointer ${
                  checked ? 'border-brand bg-emerald-50' : 'border-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand"
                  checked={checked}
                  onChange={() => toggleMajor(a.id)}
                />
                <span className="text-sm font-medium">{a.name}</span>
              </label>
            )
          })}
        </div>
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold">Custom allergens</h2>
        <div className="flex gap-2">
          <input
            className="input"
            placeholder="e.g. corn"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addCustom(customInput)
              }
            }}
          />
          <button className="btn-secondary" onClick={() => addCustom(customInput)}>
            Add
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_CUSTOM_ALLERGENS.map((s) => (
            <button
              key={s}
              className="chip bg-slate-100 text-slate-700 hover:bg-slate-200"
              onClick={() => addCustom(s)}
            >
              + {s}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {(activeProfile.custom_allergies || []).map((c) => (
            <span key={c} className="chip bg-red-100 text-red-800">
              {allergenName(c)}
              <button className="ml-1 font-bold" onClick={() => removeCustom(c)}>
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold">Risk level</h2>
        {RISK_LEVELS.map((r) => (
          <label
            key={r.id}
            className={`block rounded-xl border px-3 py-2 cursor-pointer ${
              activeProfile.risk_level === r.id ? 'border-brand bg-emerald-50' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                type="radio"
                name="risk"
                className="accent-brand"
                checked={activeProfile.risk_level === r.id}
                onChange={() => updateProfile(activeProfile.id, { risk_level: r.id })}
              />
              <span className="text-sm font-medium">{r.name}</span>
            </div>
            <p className="text-xs text-slate-500 ml-6">{r.description}</p>
          </label>
        ))}
        {activeProfile.risk_level === 'custom' && (
          <label className="flex items-center gap-2 text-sm ml-1">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand"
              checked={activeProfile.include_traces}
              onChange={(e) =>
                updateProfile(activeProfile.id, { include_traces: e.target.checked })
              }
            />
            Flag “may contain” / shared-equipment warnings
          </label>
        )}
      </div>

      <div className="text-sm text-slate-500">
        Selected allergens:{' '}
        {allProfileAllergies(activeProfile).map((a) => allergenName(a)).join(', ') || 'none'}
      </div>
    </div>
  )
}
