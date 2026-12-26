import 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { TouchableOpacity, Text } from 'react-native'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { ProfileProvider } from './src/lib/profiles'
import ScanScreen from './src/screens/ScanScreen'
import ConfirmScreen from './src/screens/ConfirmScreen'
import ResultScreen from './src/screens/ResultScreen'
import ManualScreen from './src/screens/ManualScreen'
import ProfileScreen from './src/screens/ProfileScreen'
import { brand } from './src/theme'
import type { RootStackParamList } from './src/navigation'

const Stack = createNativeStackNavigator<RootStackParamList>()

export default function App() {
  return (
    <ProfileProvider>
      <NavigationContainer>
        <StatusBar style="light" />
        <Stack.Navigator
          screenOptions={({ navigation }) => ({
            headerStyle: { backgroundColor: brand },
            headerTintColor: '#fff',
            headerRight: () => (
              <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
                <Text style={{ color: '#fff', fontWeight: '600' }}>Profile</Text>
              </TouchableOpacity>
            )
          })}
        >
          <Stack.Screen name="Scan" component={ScanScreen} options={{ title: '🛡️ SafeBite' }} />
          <Stack.Screen name="Confirm" component={ConfirmScreen} options={{ title: 'Confirm product' }} />
          <Stack.Screen name="Manual" component={ManualScreen} options={{ title: 'Enter ingredients' }} />
          <Stack.Screen name="Result" component={ResultScreen} options={{ title: 'Result' }} />
          <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile', headerRight: undefined }} />
        </Stack.Navigator>
      </NavigationContainer>
    </ProfileProvider>
  )
}
