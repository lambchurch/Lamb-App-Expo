import { useEffect, useState } from 'react'

import { useAppDispatch, useAppSelector } from './useRedux'

import { useGetMyOrgListQuery, useGetUserInfoQuery } from '@/services'
import { refreshConversationTextPreviews } from '@/services/chat-db'
import { switchChatDatabase } from '@/services/db'
import {
  allowOrgAesKeyWrites,
  clearOrgAesKey,
  getOrgAesKey,
  loadOrgAesKey,
  subscribeOrgAesKey,
} from '@/services/org-aes-key'
import { loadConversationPreviews } from '@/store'

/** 密钥写入内存后重渲染，让气泡从 content 换成解密后的 hash。 */
export function useTextCipherVersion() {
  const [version, setVersion] = useState(0)
  useEffect(() => subscribeOrgAesKey(() => setVersion(value => value + 1)), [])
  return version
}

/** 登录后拉取我的组织，把第一个组织的 key 放进钥匙串，并在冷启动时读回内存。 */
export function useOrgAesKey() {
  const dispatch = useAppDispatch()
  const token = useAppSelector((state: { user?: { token?: string } }) => state.user?.token)
  if (token) allowOrgAesKeyWrites()

  const userQuery = useGetUserInfoQuery(undefined, {
    skip: !token,
  })
  // 等本次用户信息回来再用，避免登出后缓存里的上一个 userId 把新密钥写错位置
  const userId =
    token && userQuery.isSuccess && !userQuery.isFetching
      ? (userQuery.data?.data?.userId as number | string | undefined)
      : undefined
  useGetMyOrgListQuery(userId, {
    skip: !token || userId == null || userId === '',
    refetchOnMountOrArgChange: true,
  })

  useEffect(() => {
    if (userId == null || userId === '') return
    const refresh = () => {
      if (!getOrgAesKey()) return
      void (async () => {
        try {
          await switchChatDatabase(userId)
          const changed = await refreshConversationTextPreviews()
          if (changed) dispatch(loadConversationPreviews())
        } catch {
          // 聊天库还没打开时跳过，下次密钥变化再刷
        }
      })()
    }
    refresh()
    return subscribeOrgAesKey(refresh)
  }, [dispatch, userId])

  useEffect(() => {
    if (!token) {
      void clearOrgAesKey()
      return
    }
    if (userId == null || userId === '') return
    void loadOrgAesKey(String(userId))
  }, [token, userId])
}
