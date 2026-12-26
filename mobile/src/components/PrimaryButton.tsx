import { Text, TouchableOpacity, StyleSheet } from 'react-native'
import { brand } from '../theme'

interface PrimaryButtonProps {
  title: string
  onPress: () => void
  disabled?: boolean
  variant?: 'primary' | 'secondary'
}

export default function PrimaryButton({
  title,
  onPress,
  disabled,
  variant = 'primary'
}: PrimaryButtonProps) {
  const isSecondary = variant === 'secondary'
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.btn,
        isSecondary ? styles.secondary : styles.primary,
        disabled && styles.disabled
      ]}
    >
      <Text style={[styles.text, isSecondary && styles.secondaryText]}>{title}</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  btn: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginBottom: 10 },
  primary: { backgroundColor: brand },
  secondary: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1' },
  disabled: { opacity: 0.5 },
  text: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondaryText: { color: '#334155' }
})
