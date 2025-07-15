import { router } from 'expo-router'
// import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useLayoutEffect } from 'react'

import { useUserInfo } from '@/hooks'

export default function useInitialState() {
  const { isLoginVerify } = useUserInfo()
  // useEffect(() => {
  //   if (!isLoginVerify) {
  //     // 可以使用 setTimeout 延迟跳转，确保当前屏幕完全渲染
  //     // const timer = setTimeout(() => {
  //     //   router.replace('/(auth)/login')
  //     // }, 0) // 延迟 0ms，确保当前帧渲染完成
  //     setTimeout(() => {
  //       router.replace('/start')
  //     }, 0) // 延迟 0ms，确保当前帧渲染完成
  //   }
  // }, [isLoginVerify])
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
      // if (!isLoginVerify) {

      // }
      router.replace('(main)/(tabs)/message')
    }, 0)
  }, [])
  const info = null

  return {
    info,
  }
}
