import { Redirect, router, useNavigationContainerRef, usePathname } from 'expo-router'
import { Stack } from 'expo-router/stack'
import { useEffect } from 'react'

import NavigationService from './NavigationService'

import { useVerify } from '@/hooks'

// 允许未登录访问的路由白名单
const PUBLIC_ROUTES = [
  '/invitationCode',
  '/login',
  '/privacy-policy',
  '/register',
  '/verificationlogin',
  '/index',
  '/user-agreement',
]

const RootNavigator = () => {
  const isVerify = useVerify()
  const pathname = usePathname()
  const navigationRef = useNavigationContainerRef()

  useEffect(() => {
    if (navigationRef.current) {
      NavigationService.setTopLevelNavigator(navigationRef.current)
    }
  }, [navigationRef])

  // 路由守卫：检查登录状态
  useEffect(() => {
    if (!isVerify && pathname) {
      // 检查当前路由是否在白名单中
      const isPublicRoute = PUBLIC_ROUTES.some(
        route => pathname.startsWith(route) || pathname.includes(route.replace('/(auth)', ''))
      )

      // 如果不在白名单中，重定向到登录页
      if (!isPublicRoute && navigationRef.isReady()) {
        router.replace('/login')
      }
    }
  }, [isVerify, pathname])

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
