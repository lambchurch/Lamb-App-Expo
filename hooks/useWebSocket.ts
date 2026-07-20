import { useEffect, useCallback, useRef, useState } from 'react'

import { useAppDispatch, useAppSelector } from './useRedux'

import WebSocketService from '@/services/websocket.service'
import { addMessage } from '@/store/slices/messages.slice'
import { SendMessagePayload } from '@/types/message'

/**
 * WebSocket 连接 Hook
 * 负责建立/断开 WS 连接，并将收到的消息分发到 Redux store
 */
export default function useWebSocket() {
  const dispatch = useAppDispatch()
  const token = useAppSelector((state: any) => state.user.token)
  const [isConnected, setIsConnected] = useState(false)
  const wsRef = useRef<WebSocketService | null>(null)

  useEffect(() => {
    if (!token) return

    const ws = WebSocketService.getInstance()
    wsRef.current = ws

    // 注册消息回调 - 收到消息后分发到 Redux
    ws.onMessage(message => {
      // 服务端未返回 id 时，生成唯一 id 避免去重逻辑失效
      if (!message.id) {
        message.id = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      }
      __DEV__ && console.log('[useWebSocket] dispatch addMessage:', message.id)
      dispatch(addMessage(message))
    })

    // 注册连接状态回调
    ws.onStatusChange(connected => {
      setIsConnected(connected)
    })

    // 建立连接
    ws.connect(token)

    // connect() 内部检测到已连接时会直接 return，onopen 不会再触发
    // 因此必须手动同步当前状态，避免 isConnected 一直为 false
    if (ws.isConnected) {
      setIsConnected(true)
    }

    // 页面卸载时清理回调，避免单例上挂着指向已卸载组件的僵尸回调
    return () => {
      ws.onMessage(null as any)
      ws.onStatusChange(null as any)
    }
  }, [token, dispatch])

  const sendMessage = useCallback((payload: SendMessagePayload) => {
    return wsRef.current?.sendMessage(payload) ?? false
  }, [])

  const disconnect = useCallback(() => {
    wsRef.current?.disconnect()
  }, [])

  return {
    isConnected,
    sendMessage,
    disconnect,
  }
}
