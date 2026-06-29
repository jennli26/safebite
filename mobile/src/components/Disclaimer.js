import { View, Text, StyleSheet } from 'react-native'

export default function Disclaimer() {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>
        SafeBite is a screening aid, not a guarantee of safety. Always read the
        package label and consult your doctor about food allergies.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#f1f5f9', borderRadius: 12, padding: 12, marginBottom: 12 },
  text: { color: '#64748b', fontSize: 12 }
})
