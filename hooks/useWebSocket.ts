import { useEffect, useCallback, useRef, useState } from 'react'
import { AppState, AppStateStatus, DeviceEventEmitter } from 'react-native'

import { useAppDispatch, useAppSelector } from './useRedux'

import { useGetFriendsListQuery, useGetGroupListQuery, useGetUserInfoQuery } from '@/services'
import { getLatestMessageId } from '@/services/chat-db'
import { switchChatDatabase } from '@/services/db'
import { useGetMessageHistoryQuery } from '@/services/message.service'
import { loadOrgAesKey } from '@/services/org-aes-key'
import WebSocketService from '@/services/websocket.service'
import { userLogout } from '@/store'
import {
  addMessage,
  backfillConversationProfiles,
  loadConversationPreviews,
  setHistoryReady,
  syncHistoryMessages,
} from '@/store/slices/messages.slice'
import { SendMessagePayload, WSMessage } from '@/types/message'
import { HISTORY_RESYNC_EVENT } from '@/utils/openPushConversation'

/**
 * 应用级 WS 生命周期：登录后先拉历史，再在前台保持长连接；进后台断开，回前台重拉历史后重连。
 * 只应在根布局挂载一次，聊天页不要再 connect/disconnect。
 */
export function useWebSocketGateway() {
  const dispatch = useAppDispatch()
  const token = useAppSelector((state: any) => state.user.token)
  const { data: userData } = useGetUserInfoQuery(undefined, {
    skip: !token,
    refetchOnMountOrArgChange: true,
  })
  const currentUserId = userData?.data?.userId as number | undefined
  const currentUserIdRef = useRef(currentUserId)
  currentUserIdRef.current = currentUserId
  const appStateRef = useRef<AppStateStatus>(AppState.currentState)
  const [resumeKey, setResumeKey] = useState(0)
  const [fromId, setFromId] = useState<string | number | null>(null)

  const friendsQuery = useGetFriendsListQuery(undefined, { skip: !token })
  const friendsUpdatedAt = friendsQuery.dataUpdatedAt
  const historyReady = useAppSelector((state: any) => state.messages?.historyReady ?? false)
  const groupsQuery = useGetGroupListQuery(undefined, { skip: !token })
  const groupsUpdatedAt = groupsQuery.dataUpdatedAt
  const contactsReady =
    (friendsQuery.isSuccess || friendsQuery.isError) &&
    (groupsQuery.isSuccess || groupsQuery.isError)

  useEffect(() => {
    if (!token || !historyReady) return
    if (!friendsQuery.isSuccess && !groupsQuery.isSuccess) return
    dispatch(backfillConversationProfiles())
  }, [
    token,
    historyReady,
    friendsQuery.isSuccess,
    friendsUpdatedAt,
    groupsQuery.isSuccess,
    groupsUpdatedAt,
    dispatch,
  ])

  useEffect(() => {
    if (!token || !currentUserId) {
      setFromId(null)
      return
    }
    let cancelled = false
    setFromId(null)
    dispatch(setHistoryReady(false))
    ;(async () => {
      try {
        await switchChatDatabase(currentUserId)
        await loadOrgAesKey(String(currentUserId))
        const id = await getLatestMessageId()
        if (!cancelled) setFromId(id)
      } catch {
        if (!cancelled) setFromId(0)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token, currentUserId, resumeKey, dispatch])

  const skipHistory = !token || !currentUserId || fromId === null || !contactsReady
  const {
    data: historyData,
    isSuccess: historySuccess,
    isError: historyError,
    isFetching: historyFetching,
  } = useGetMessageHistoryQuery(
    { fromId: fromId ?? 0, resumeKey },
    {
      skip: skipHistory,
      refetchOnMountOrArgChange: true,
    }
  )

  useEffect(() => {
    const ws = WebSocketService.getInstance()

    const unsubscribeMessage = ws.onMessage(message => {
      if (!message.id) {
        message.id = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      }
      __DEV__ && console.log('[useWebSocket] dispatch addMessage:', message)
      dispatch(addMessage({ ...message, currentUserId: currentUserIdRef.current }))
    })

    const unsubscribeAuthExpired = ws.onAuthExpired(() => {
      __DEV__ && console.warn('[WS] token expired (403), clearing token')
      dispatch(userLogout())
    })

    const syncConnection = (nextAppState: AppStateStatus) => {
      const prev = appStateRef.current
      appStateRef.current = nextAppState
      if (!token) {
        ws.disconnect()
        return
      }
      if (nextAppState === 'background') {
        ws.disconnect()
        return
      }
      if (nextAppState === 'active' && prev !== 'active') {
        ws.disconnect()
        setResumeKey(key => key + 1)
      }
    }

    syncConnection(AppState.currentState)
    const sub = AppState.addEventListener('change', syncConnection)
    const resyncSub = DeviceEventEmitter.addListener(HISTORY_RESYNC_EVENT, () => {
      setResumeKey(key => key + 1)
    })

    return () => {
      sub.remove()
      resyncSub.remove()
      unsubscribeMessage()
      unsubscribeAuthExpired()
      ws.disconnect()
    }
  }, [token, dispatch])

  useEffect(() => {
    if (skipHistory || historyFetching) return
    if (!historySuccess && !historyError) return

    let cancelled = false
    const ws = WebSocketService.getInstance()

    ;(async () => {
      try {
        const messages = (historyData?.data?.messages || []) as WSMessage[]
        if (historySuccess && messages.length) {
          await dispatch(syncHistoryMessages(messages)).unwrap()
        }
        await dispatch(loadConversationPreviews()).unwrap()
      } catch (err) {
        __DEV__ && console.warn('[WS] sync history failed', err)
      }
      if (cancelled || !token) return
      dispatch(setHistoryReady(true))
      if (AppState.currentState === 'active') {
        ws.connect(token)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [
    skipHistory,
    historyFetching,
    historySuccess,
    historyError,
    historyData,
    token,
    dispatch,
    resumeKey,
  ])
}

/**
 * 聊天页使用：只负责发消息和读连接状态，离开页面不断开。
 */
export default function useWebSocket() {
  const wsRef = useRef(WebSocketService.getInstance())
  const [isConnected, setIsConnected] = useState(() => wsRef.current.isConnected)

  useEffect(() => {
    const ws = WebSocketService.getInstance()
    wsRef.current = ws
    setIsConnected(ws.isConnected)
    return ws.onStatusChange(setIsConnected)
  }, [])

  const sendMessage = useCallback((payload: SendMessagePayload) => {
    return wsRef.current.sendMessage(payload)
  }, [])

  const disconnect = useCallback(() => {
    wsRef.current.disconnect()
  }, [])

  return {
    isConnected,
    sendMessage,
    disconnect,
  }
}
