import { router } from 'expo-router'
// import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useLayoutEffect } from 'react'

import { useUserInfo } from '@/hooks'

export default function useInitialState() {
  const { isVerify } = useUserInfo()
  /**
   * 非登录状态需要立即显示内容页面
   */
  // useEffect(() => {
  //   if (!isLogined) {
  //     SplashScreen.hideAsync()
  //   }
  // }, [isLogined])
  useEffect(() => {
    console.log('isVerify', isVerify)
    setTimeout(() => {
      if (isVerify) {
        router.replace('(main)/(tabs)/message')
      }
    }, 0)
  }, [isVerify])
  const info = null

  return {
    info,
  }
}
