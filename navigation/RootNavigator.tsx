import { Stack } from 'expo-router/stack'

import { useInitialState, useVerify } from '@/hooks'
const RootNavigator = () => {
  const { info } = useInitialState()
  return (
    <Stack>
      <Stack.Screen
        name="(main)/(tabs)"
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen name="(main)/products/index" getId={({ params }) => params.category} />
    </Stack>
  )
}

export default RootNavigator
