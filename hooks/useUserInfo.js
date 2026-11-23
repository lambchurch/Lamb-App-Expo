import { router } from 'expo-router'
import { useEffect } from 'react'

import { useAppDispatch } from './useRedux'
import useVerify from './useVerify'

import { useGetUserInfoQuery } from '@/services'
import { userLogout } from '@/store'

export default function useUserInfo() {
  const dispatch = useAppDispatch()
  const isVerify = useVerify()

  const { data, isLoading, error, isError } = useGetUserInfoQuery(undefined, {
    skip: !isVerify,
    refetchOnMountOrArgChange: true,
  })

  const isLoginVerify = !isVerify ? false : isLoading ? false : !!data?.data

  const mustAuthAction = nextAction => {
    if (!isLoginVerify) {
      return router.replace('/login')
    }
    nextAction()
  }

  // 仅在渲染后触发，避免在渲染期直接 dispatch；且只针对登录过期错误码登出
  useEffect(() => {
    if (isError && error?.data?.code === 50018) {
      dispatch(userLogout())
    }
  }, [isError, error, dispatch])

  return {
    userInfo: data?.data,
    isVerify,
    isLoginVerify,
    mustAuthAction,
    isLoading,
    error,
    isError,
  }
}
