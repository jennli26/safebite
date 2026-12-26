import { Link } from 'react-router-dom'
import { useProfiles, allProfileAllergies } from '../lib/profileStore.tsx'
import { allergenName } from '../lib/allergens.ts'

export default function ProfileSelector() {
  const { profiles, activeId, setActiveId, activeProfile } = useProfiles()
  const allergies = allProfileAllergies(activeProfile)

  return (
    <div className="card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-700">Allergy profile</h2>
        <Link to="/profile" className="text-sm font-medium text-brand hover:underline">
          Manage
        </Link>
      </div>
      <select
        className="input mt-2"
        value={activeId}
        onChange={(e) => setActiveId(e.target.value)}
      >
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {p.profile_name} — {p.risk_level}
          </option>
        ))}
      </select>
      <div className="mt-3 flex flex-wrap gap-2">
        {allergies.length === 0 && (
          <span className="text-sm text-slate-500">No allergens selected yet.</span>
        )}
        {allergies.map((id) => (
          <span key={id} className="chip bg-red-100 text-red-800">
            {allergenName(id)}
          </span>
        ))}
      </div>
    </div>
  )
}
