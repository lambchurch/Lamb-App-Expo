import { router, useRootNavigationState } from 'expo-router'
// import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useLayoutEffect } from 'react'

import { useUserInfo } from '@/hooks'

export default function useInitialState() {
  const { isVerify, mustAuthAction } = useUserInfo()
  /**
   * 非登录状态需要立即显示内容页面
   */
  // useEffect(() => {
  //   if (!isLogined) {
  //     SplashScreen.hideAsync()
  //   }
  // }, [isLogined])
  useEffect(() => {
    setTimeout(() => {
      if (isVerify) {
        router.replace('(main)/(tabs)/message')
        //  router.replace('(main)/(tabs)/friends')
        // router.push(`/addFriendDetail/1`)
      } else {
        mustAuthAction()
      }
    }, 0)
  }, [isVerify])
  const info = null

  return {
    info,
  }
}
