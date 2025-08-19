import { Redirect, router, useNavigationContainerRef } from 'expo-router'
import { Stack } from 'expo-router/stack'
import { useEffect } from 'react'

import NavigationService from './NavigationService'

import { useInitialState, useVerify } from '@/hooks'

const RootNavigator = () => {
  const { initialRouteName } = useInitialState()
  const navigationRef = useNavigationContainerRef()

  useEffect(() => {
    if (navigationRef.current) {
      // 可以在这里访问导航容器的属性和方法
      NavigationService.setTopLevelNavigator(navigationRef.current)
    }
  }, [navigationRef])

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
