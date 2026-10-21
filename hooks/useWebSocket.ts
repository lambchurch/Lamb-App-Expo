import { useEffect, useCallback, useRef, useState } from 'react'
import { AppState, AppStateStatus } from 'react-native'

import { useAppDispatch, useAppSelector } from './useRedux'

import WebSocketService from '@/services/websocket.service'
import { userLogout } from '@/store'
import { addMessage } from '@/store/slices/messages.slice'
import { SendMessagePayload } from '@/types/message'

/**
 * 应用级 WS 生命周期：登录后前台保持长连接，进后台断开，回前台重连。
 * 只应在根布局挂载一次，聊天页不要再 connect/disconnect。
 */
export function useWebSocketGateway() {
  const dispatch = useAppDispatch()
  const token = useAppSelector((state: any) => state.user.token)
  const appStateRef = useRef<AppStateStatus>(AppState.currentState)

  useEffect(() => {
    const ws = WebSocketService.getInstance()

    const unsubscribeMessage = ws.onMessage(message => {
      if (!message.id) {
        message.id = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      }
      __DEV__ && console.log('[useWebSocket] dispatch addMessage:', message)
      dispatch(addMessage(message))
    })

    const unsubscribeAuthExpired = ws.onAuthExpired(() => {
      __DEV__ && console.warn('[WS] token expired (403), clearing token')
      dispatch(userLogout())
    })

    const syncConnection = (nextAppState: AppStateStatus) => {
      appStateRef.current = nextAppState
      if (!token) {
        ws.disconnect()
        return
      }
      if (nextAppState === 'active') {
        ws.connect(token)
        return
      }
      if (nextAppState === 'background') {
        ws.disconnect()
      }
    }

    syncConnection(AppState.currentState)
    const sub = AppState.addEventListener('change', syncConnection)

    return () => {
      sub.remove()
      unsubscribeMessage()
      unsubscribeAuthExpired()
      ws.disconnect()
    }
  }, [token, dispatch])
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
