import { router, usePathname } from 'expo-router'
import { Stack } from 'expo-router/stack'
import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import NavigationService from './NavigationService'

import { useVerify } from '@/hooks'
import {
  getIncomingShare,
  pullIncomingShare,
  subscribeIncomingShare,
  subscribeNativeShare,
} from '@/utils/incomingShare'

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

// 已登录不应再停留的启动/登录页（会作为 Tabs 的返回栈底）
const AUTH_LANDING_ROUTES = ['/', '/index', '/login', '/verificationlogin']

const RootNavigator = () => {
  const isVerify = useVerify()
  const pathname = usePathname()
  const insets = useSafeAreaInsets()
  const [shareTick, setShareTick] = useState(0)

  useEffect(() => {
    NavigationService.setCurrentPath(pathname)
  }, [pathname])

  useEffect(() => subscribeIncomingShare(() => setShareTick(tick => tick + 1)), [])

  useEffect(() => {
    pullIncomingShare()
    return subscribeNativeShare(() => {
      pullIncomingShare()
    })
  }, [])

  // 路由守卫：检查登录状态
  useEffect(() => {
    if (!pathname) return

    if (!isVerify) {
      const isPublicRoute = PUBLIC_ROUTES.some(
        route => pathname.startsWith(route) || pathname.includes(route.replace('/(auth)', ''))
      )
      if (!isPublicRoute) {
        router.replace('/login')
      }
      return
    }

    if (AUTH_LANDING_ROUTES.includes(pathname)) {
      router.replace(getIncomingShare().length ? '/shareToChat' : '/message')
    }
  }, [isVerify, pathname, shareTick])

  useEffect(() => {
    if (!isVerify || !pathname || !getIncomingShare().length) return
    if (pathname.includes('shareToChat')) return
    if (AUTH_LANDING_ROUTES.includes(pathname)) return
    router.push('/shareToChat')
  }, [isVerify, pathname, shareTick])

  return (
    <Stack
      screenOptions={{
        statusBarTranslucent: false,
        ...(Platform.OS === 'android'
          ? {
              headerStatusBarHeight: insets.top,
              statusBarStyle: 'dark',
              statusBarBackgroundColor: '#ffffff',
            }
          : {}),
      }}
    >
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
          gestureEnabled: false,
        }}
      />
      {/* <Stack.Screen name="(main)/products/index" getId={({ params }) => params.category} /> */}
    </Stack>
  )
}

export default RootNavigator
