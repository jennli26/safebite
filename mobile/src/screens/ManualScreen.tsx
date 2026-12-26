import { useState } from 'react'
import { ScrollView, View, Text, TextInput, StyleSheet, ActivityIndicator } from 'react-native'
import { checkIngredients } from '../lib/api'
import { useProfiles } from '../lib/profiles'
import { ui } from '../theme'
import PrimaryButton from '../components/PrimaryButton'
import Disclaimer from '../components/Disclaimer'
import type { ScreenProps } from '../navigation'

export default function ManualScreen({ route, navigation }: ScreenProps<'Manual'>) {
  const { activeProfile } = useProfiles()
  const barcode = route.params?.barcode || ''
  const reason = route.params?.reason
  const [ingredients, setIngredients] = useState('')
  const [traces, setTraces] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function runCheck() {
    setLoading(true)
    setError('')
    try {
      const result = await checkIngredients({ ingredientsText: ingredients, tracesStatement: traces, barcode, profile: activeProfile })
      const product = { barcode, product_name: 'Manually entered product', ingredients_text: ingredients, traces_statement: traces, data_source: 'Manual entry' }
      navigation.navigate('Result', { result, product, profile: activeProfile })
    } catch {
      setError('Could not check these ingredients. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <ScrollView style={ui.screen}>
      <Text style={ui.title}>Enter ingredients</Text>
      {!!reason && <View style={styles.warn}><Text style={styles.warnText}>{reason}</Text></View>}
      <View style={ui.card}>
        <Text style={styles.label}>Ingredient list</Text>
        <TextInput style={[ui.input, styles.area]} multiline placeholder="wheat flour, sugar, whey, soy lecithin" value={ingredients} onChangeText={setIngredients} />
        <Text style={styles.label}>“Contains” / “May contain” (optional)</Text>
        <TextInput style={ui.input} placeholder="May contain peanuts." value={traces} onChangeText={setTraces} />
        <PrimaryButton title={loading ? 'Checking…' : 'Check allergens'} onPress={runCheck} disabled={!ingredients.trim() || loading} />
        {loading && <ActivityIndicator color={ui.brand} />}
        {!!error && <Text style={styles.error}>{error}</Text>}
      </View>
      <Disclaimer />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  label: { fontWeight: '600', color: '#334155', marginBottom: 4 },
  area: { height: 100, textAlignVertical: 'top' },
  warn: { backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 12, padding: 12, marginBottom: 12 },
  warnText: { color: '#92400e' },
  error: { color: '#dc2626', marginTop: 6 }
})
