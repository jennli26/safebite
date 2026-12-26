import { ScrollView, View, Text, StyleSheet } from 'react-native'
import { allergenName } from '../lib/allergens'
import { ui } from '../theme'
import PrimaryButton from '../components/PrimaryButton'
import Disclaimer from '../components/Disclaimer'
import type { RootStackParamList, ScreenProps } from '../navigation'
import type { ResultType } from '../../../shared/api-types'

// Keys must match the backend result values (RESULT in server/services/matcher.ts).
const STYLES: Record<ResultType, { bg: string; icon: string }> = {
  contains_allergen: { bg: '#dc2626', icon: '⛔' },
  possible_risk: { bg: '#f59e0b', icon: '⚠️' },
  no_match: { bg: '#059669', icon: '✅' },
  ingredient_unavailable: { bg: '#64748b', icon: 'ℹ️' }
}

export default function ResultScreen({ route, navigation }: ScreenProps<'Result'>) {
  const { result, product, profile }: Partial<RootStackParamList['Result']> = route.params || {}
  if (!result) return null
  const style = STYLES[result.result] || STYLES.ingredient_unavailable

  return (
    <ScrollView style={ui.screen}>
      <View style={[styles.banner, { backgroundColor: style.bg }]}>
        <Text style={styles.icon}>{style.icon}</Text>
        <Text style={styles.bannerTitle}>{result.displayResult}</Text>
        <Text style={styles.bannerMsg}>{result.message}</Text>
      </View>

      {result.matchedAllergens.length > 0 && (
        <View style={ui.card}>
          <Text style={styles.h}>Detected allergens</Text>
          {result.matchedAllergens.map((m, i) => (
            <View key={i} style={styles.row}>
              <Text style={styles.bold}>{allergenName(m.allergen)}</Text>
              <Text style={styles.muted}>{m.matchedTerm}</Text>
            </View>
          ))}
        </View>
      )}

      {result.warnings.length > 0 && (
        <View style={ui.card}>
          <Text style={styles.h}>Cross-contact warnings</Text>
          {result.warnings.map((w, i) => <Text key={i} style={styles.body}>• {w.text}</Text>)}
        </View>
      )}

      <View style={ui.card}>
        <View style={styles.row}><Text style={styles.muted}>Profile</Text><Text style={styles.bold}>{profile?.profile_name} ({profile?.risk_level})</Text></View>
        {!!product && <View style={styles.row}><Text style={styles.muted}>Source</Text><Text style={styles.bold}>{product.data_source}</Text></View>}
      </View>

      <Disclaimer />
      <PrimaryButton title="Scan another product" onPress={() => navigation.navigate('Scan')} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  banner: { borderRadius: 16, padding: 18, marginBottom: 12 },
  icon: { fontSize: 28 },
  bannerTitle: { color: '#fff', fontSize: 22, fontWeight: '700', marginTop: 4 },
  bannerMsg: { color: 'rgba(255,255,255,0.9)', marginTop: 6 },
  h: { fontWeight: '700', marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  bold: { fontWeight: '600' },
  muted: { color: '#64748b' },
  body: { color: '#1e293b', marginBottom: 2 }
})
