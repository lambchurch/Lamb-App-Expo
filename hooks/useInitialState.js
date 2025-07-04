import { router } from 'expo-router'
import { useEffect, useLayoutEffect } from 'react'

import { useUserInfo } from '@/hooks'

export default function useInitialState() {
  const { isLoginVerify } = useUserInfo()
  useEffect(() => {
    if (!isLoginVerify) {
      // 可以使用 setTimeout 延迟跳转，确保当前屏幕完全渲染
      const timer = setTimeout(() => {
        router.replace('/(auth)/login')
      }, 0) // 延迟 0ms，确保当前帧渲染完成

      return () => clearTimeout(timer)
    }
  }, [isLoginVerify])
  const info = null
  return {
    info,
  }
}
