import { useEffect, useRef, useState } from 'react'
import { View, Text, TextInput, StyleSheet, ActivityIndicator } from 'react-native'
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type BarcodeType
} from 'expo-camera'
import { lookupBarcode, BARCODE_STATUS } from '../lib/api'
import { ui } from '../theme'
import PrimaryButton from '../components/PrimaryButton'
import type { ScreenProps } from '../navigation'

const BARCODE_TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39']

export default function ScanScreen({ navigation }: ScreenProps<'Scan'>) {
  const [permission, requestPermission] = useCameraPermissions()
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const [manual, setManual] = useState('')
  const lockRef = useRef(false)

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) requestPermission()
  }, [permission])

  async function runLookup(barcode: string) {
    const code = String(barcode).replace(/\D/g, '')
    if (!code) return
    setLoading(true)
    setNotice('')
    const res = await lookupBarcode(code)
    setLoading(false)
    if (res.status === BARCODE_STATUS.FOUND) {
      navigation.navigate('Confirm', { product: res.product })
    } else if (res.status === BARCODE_STATUS.NOT_FOUND) {
      navigation.navigate('Manual', { barcode: code, reason: res.message })
    } else {
      setNotice(res.message || 'Lookup unavailable. Try again or enter ingredients manually.')
      lockRef.current = false
    }
  }

  function onScan({ data }: BarcodeScanningResult) {
    if (lockRef.current) return
    lockRef.current = true
    runLookup(data)
  }

  return (
    <View style={ui.screen}>
      <View style={styles.camera}>
        {permission?.granted ? (
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
            onBarcodeScanned={loading ? undefined : onScan}
          />
        ) : (
          <View style={styles.center}>
            <Text style={styles.muted}>Camera permission is needed to scan.</Text>
            <PrimaryButton title="Allow camera" onPress={requestPermission} />
          </View>
        )}
      </View>

      {loading ? <ActivityIndicator color={ui.brand} /> : <Text style={styles.muted}>Center the barcode in the frame.</Text>}
      {!!notice && <Text style={styles.error}>{notice}</Text>}

      <Text style={styles.label}>Or enter barcode</Text>
      <TextInput
        style={ui.input}
        keyboardType="number-pad"
        placeholder="012345678905"
        value={manual}
        onChangeText={setManual}
      />
      <PrimaryButton title="Look up product" onPress={() => runLookup(manual)} disabled={loading} />
    </View>
  )
}

const styles = StyleSheet.create({
  camera: { height: 280, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000', marginBottom: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  muted: { color: '#64748b', textAlign: 'center', marginBottom: 8 },
  error: { color: '#dc2626', textAlign: 'center', marginBottom: 8 },
  label: { fontWeight: '600', color: '#334155', marginTop: 8, marginBottom: 4 }
})
