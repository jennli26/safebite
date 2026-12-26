import { useState } from 'react'
import { ScrollView, View, Text, Image, StyleSheet, ActivityIndicator } from 'react-native'
import { confirmCheck } from '../lib/api'
import { useProfiles } from '../lib/profiles'
import { ui } from '../theme'
import PrimaryButton from '../components/PrimaryButton'
import type { ScreenProps } from '../navigation'

const norm = (s: string | null | undefined) => (s || '').trim()

export default function ConfirmScreen({ route, navigation }: ScreenProps<'Confirm'>) {
  const product = route.params?.product
  const { activeProfile } = useProfiles()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (!product) return null

  const hasIngredients = norm(product.ingredients_text).length > 0
  const hasStatement = norm(product.allergen_statement).length > 0
  const ingredientDataMissing = !hasIngredients && !hasStatement

  async function runCheck() {
    setLoading(true)
    setError('')
    try {
      const result = await confirmCheck({ barcode: product.barcode, profile: activeProfile })
      navigation.navigate('Result', { result, product, profile: activeProfile })
    } catch {
      setError('Could not check this product. Try again or enter ingredients manually.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <ScrollView style={ui.screen}>
      <Text style={ui.title}>We found this product</Text>
      <View style={ui.card}>
        {!!product.image_url && <Image source={{ uri: product.image_url }} style={styles.img} />}
        <Row label="Product" value={product.product_name} />
        <Row label="Brand" value={product.brand} />
        <Row label="Barcode" value={product.barcode} />
        <Text style={styles.h}>Ingredients</Text>
        <Text style={styles.body}>{hasIngredients ? product.ingredients_text : 'Not available in database.'}</Text>
        {hasStatement && <><Text style={styles.h}>Allergen statement</Text><Text style={styles.body}>{product.allergen_statement}</Text></>}
        {!!product.traces_statement && <><Text style={styles.h}>May contain / traces</Text><Text style={styles.body}>{product.traces_statement}</Text></>}
      </View>

      <View style={styles.warn}><Text style={styles.warnText}>Please compare this with your package label. Ingredients may change.</Text></View>

      {ingredientDataMissing ? (
        <>
          <Text style={styles.body}>Ingredient info is missing. Enter it manually.</Text>
          <PrimaryButton title="Enter ingredients manually" onPress={() => navigation.navigate('Manual', { barcode: product.barcode })} />
        </>
      ) : (
        <>
          <PrimaryButton title={loading ? 'Checking…' : '✅ Looks correct — check allergens'} onPress={runCheck} disabled={loading} />
          {loading && <ActivityIndicator color={ui.brand} />}
          {!!error && <Text style={styles.error}>{error}</Text>}
          <PrimaryButton variant="secondary" title="Ingredients differ — enter manually" onPress={() => navigation.navigate('Manual', { barcode: product.barcode })} />
        </>
      )}
    </ScrollView>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return <View style={styles.row}><Text style={styles.muted}>{label}</Text><Text style={styles.val}>{value}</Text></View>
}

const styles = StyleSheet.create({
  img: { height: 160, borderRadius: 12, resizeMode: 'contain', marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  muted: { color: '#64748b' },
  val: { fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  h: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginTop: 8 },
  body: { color: '#1e293b' },
  warn: { backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 12, padding: 12, marginBottom: 12 },
  warnText: { color: '#92400e' },
  error: { color: '#dc2626', marginBottom: 8 }
})
