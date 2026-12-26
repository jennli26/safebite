import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Profile } from '../../../shared/api-types'

const STORAGE_KEY = 'safebite.profiles.v1'
const ACTIVE_KEY = 'safebite.activeProfile.v1'

interface ProfileContextValue {
  profiles: Profile[]
  activeProfile: Profile
  activeId: string
  setActiveId: (id: string) => void
  addProfile: (name?: string) => Profile
  updateProfile: (id: string, patch: Partial<Omit<Profile, 'id'>>) => void
  deleteProfile: (id: string) => void
}

const ProfileContext = createContext<ProfileContextValue | null>(null)

function makeId(): string {
  return 'profile_' + Math.random().toString(36).slice(2, 9)
}

const DEFAULT_PROFILE: Profile = {
  id: 'profile_default',
  profile_name: 'My profile',
  allergies: ['peanut', 'tree_nut'],
  custom_allergies: [],
  risk_level: 'strict',
  include_traces: true
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState([DEFAULT_PROFILE])
  const [activeId, setActiveId] = useState(DEFAULT_PROFILE.id)
  const [ready, setReady] = useState(false)

  // Load persisted profiles once.
  useEffect(() => {
    ;(async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY)
        const active = await AsyncStorage.getItem(ACTIVE_KEY)
        const parsed = raw ? JSON.parse(raw) : null
        if (Array.isArray(parsed) && parsed.length) setProfiles(parsed)
        if (active) setActiveId(active)
      } catch {
        // ignore corrupt storage
      } finally {
        setReady(true)
      }
    })()
  }, [])

  useEffect(() => {
    if (ready) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profiles))
  }, [profiles, ready])

  useEffect(() => {
    if (ready) AsyncStorage.setItem(ACTIVE_KEY, activeId)
  }, [activeId, ready])

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeId) || profiles[0],
    [profiles, activeId]
  )

  function addProfile(name = 'New profile'): Profile {
    const profile: Profile = {
      id: makeId(),
      profile_name: name,
      allergies: [],
      custom_allergies: [],
      risk_level: 'strict',
      include_traces: true
    }
    setProfiles((prev) => [...prev, profile])
    setActiveId(profile.id)
    return profile
  }

  function updateProfile(id: string, patch: Partial<Omit<Profile, 'id'>>) {
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }

  function deleteProfile(id: string) {
    setProfiles((prev) => {
      const next = prev.filter((p) => p.id !== id)
      const safe = next.length ? next : [DEFAULT_PROFILE]
      if (id === activeId) setActiveId(safe[0].id)
      return safe
    })
  }

  const value = { profiles, activeProfile, activeId, setActiveId, addProfile, updateProfile, deleteProfile }
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}

export function useProfiles(): ProfileContextValue {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfiles must be used within ProfileProvider')
  return ctx
}
