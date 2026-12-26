import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { CheckedProduct, CheckResult, Product, Profile } from '../../shared/api-types'

export type RootStackParamList = {
  Scan: undefined
  Confirm: { product: Product }
  Manual: { barcode: string; reason?: string }
  Result: { result: CheckResult; product: CheckedProduct; profile: Profile }
  Profile: undefined
}

export type ScreenProps<Name extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  Name
>
