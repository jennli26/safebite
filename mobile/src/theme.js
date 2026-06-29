import { StyleSheet } from 'react-native'

export const brand = '#0ea5e9'

export const ui = {
  brand,
  screen: { flex: 1, padding: 16, backgroundColor: '#f8fafc' },
  ...StyleSheet.create({
    screen: { flex: 1, padding: 16, backgroundColor: '#f8fafc' },
    card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
    title: { fontSize: 20, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
    input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, backgroundColor: '#fff', marginBottom: 12 }
  })
}
