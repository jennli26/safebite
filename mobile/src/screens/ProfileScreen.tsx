import { useState } from 'react'
import { ScrollView, View, Text, TextInput, TouchableOpacity, StyleSheet, Switch } from 'react-native'
import { useProfiles } from '../lib/profiles'
import { MAJOR_ALLERGENS, RISK_LEVELS, allergenName } from '../lib/allergens'
import { ui, brand } from '../theme'

export default function ProfileScreen() {
  const { activeProfile, updateProfile } = useProfiles()
  const [custom, setCustom] = useState('')
  const p = activeProfile

  const toggle = (id: string) => {
    const has = p.allergies.includes(id)
    updateProfile(p.id, { allergies: has ? p.allergies.filter((a) => a !== id) : [...p.allergies, id] })
  }
  const addCustom = () => {
    const c = custom.trim().toLowerCase()
    if (c && !(p.custom_allergies || []).includes(c)) updateProfile(p.id, { custom_allergies: [...(p.custom_allergies || []), c] })
    setCustom('')
  }
  const removeCustom = (c: string) => updateProfile(p.id, { custom_allergies: p.custom_allergies.filter((x) => x !== c) })

  return (
    <ScrollView style={ui.screen}>
      <Text style={ui.title}>Allergy profile</Text>
      <View style={ui.card}>
        <Text style={styles.label}>Profile name</Text>
        <TextInput style={ui.input} value={p.profile_name} onChangeText={(v) => updateProfile(p.id, { profile_name: v })} />
      </View>

      <View style={ui.card}>
        <Text style={styles.h}>Major allergens</Text>
        <View style={styles.chips}>
          {MAJOR_ALLERGENS.map((a) => {
            const on = p.allergies.includes(a.id)
            return (
              <TouchableOpacity key={a.id} onPress={() => toggle(a.id)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{a.name}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
      </View>

      <View style={ui.card}>
        <Text style={styles.h}>Custom allergens</Text>
        <View style={styles.chips}>
          {(p.custom_allergies || []).map((c) => (
            <TouchableOpacity key={c} onPress={() => removeCustom(c)} style={[styles.chip, styles.chipOn]}>
              <Text style={styles.chipTextOn}>{allergenName(c)} ✕</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput style={ui.input} placeholder="Add allergen + enter" value={custom} onChangeText={setCustom} onSubmitEditing={addCustom} />
      </View>

      <View style={ui.card}>
        <Text style={styles.h}>Risk level</Text>
        {RISK_LEVELS.map((r) => (
          <TouchableOpacity key={r.id} style={styles.opt} onPress={() => updateProfile(p.id, { risk_level: r.id })}>
            <Text style={p.risk_level === r.id ? styles.optOn : styles.opt0}>{p.risk_level === r.id ? '●' : '○'} {r.name}</Text>
          </TouchableOpacity>
        ))}
        <View style={styles.row}><Text>Include “may contain” / traces</Text><Switch value={p.include_traces} onValueChange={(v) => updateProfile(p.id, { include_traces: v })} /></View>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  label: { fontWeight: '600', color: '#334155', marginBottom: 4 },
  h: { fontWeight: '700', marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipOn: { backgroundColor: brand, borderColor: brand },
  chipText: { color: '#334155' },
  chipTextOn: { color: '#fff' },
  opt: { paddingVertical: 6 },
  opt0: { color: '#334155' },
  optOn: { color: brand, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }
})
