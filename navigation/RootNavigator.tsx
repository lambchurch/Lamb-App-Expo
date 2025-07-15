import { Redirect } from 'expo-router'
import { Stack } from 'expo-router/stack'

import { useInitialState, useVerify } from '@/hooks'
const RootNavigator = () => {
  const { initialRouteName } = useInitialState()

  return (
    <Stack>
      <Stack.Screen
        name="(auth)/index"
        options={{
          headerShown: false,
          headerBackTitle: ' ',
        }}
      />
      <Stack.Screen
        name="(main)/(tabs)"
        options={{
          headerShown: false,
          headerBackTitle: ' ',
        }}
      />
      {/* <Stack.Screen name="(main)/products/index" getId={({ params }) => params.category} /> */}
    </Stack>
  )
}

export default RootNavigator
