import { WSMessage, SendMessagePayload } from '@/types/message'

type MessageHandler = (message: WSMessage) => void
type StatusHandler = (connected: boolean) => void
type AuthExpiredHandler = () => void

function isAuthRejectedClose(event: { code: number; reason?: string }) {
  const reason = String(event.reason || '')
  return event.code === 1006 && /403|401/.test(reason)
}

const WS_BASE_URL =
  process.env.EXPO_PUBLIC_WS_URL || process.env.EXPO_PUBLIC_BASE_URL?.replace(/^http/, 'ws')

class WebSocketService {
  private ws: WebSocket | null = null
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private token: string = ''
  /** 主动断开（登出 / 进后台）时禁止 onclose 自动重连 */
  private allowReconnect = false

  private messageHandlers = new Set<MessageHandler>()
  private statusHandlers = new Set<StatusHandler>()
  private authExpiredHandlers = new Set<AuthExpiredHandler>()

  private static instance: WebSocketService | null = null

  static getInstance(): WebSocketService {
    if (!WebSocketService.instance) {
      WebSocketService.instance = new WebSocketService()
    }
    return WebSocketService.instance
  }

  /** 注册消息回调，返回取消函数 */
  onMessage(handler: MessageHandler) {
    this.messageHandlers.add(handler)
    return () => {
      this.messageHandlers.delete(handler)
    }
  }

  /** 注册连接状态回调，返回取消函数 */
  onStatusChange(handler: StatusHandler) {
    this.statusHandlers.add(handler)
    return () => {
      this.statusHandlers.delete(handler)
    }
  }

  /** token 失效（握手 403/401）时通知，返回取消函数 */
  onAuthExpired(handler: AuthExpiredHandler) {
    this.authExpiredHandlers.add(handler)
    return () => {
      this.authExpiredHandlers.delete(handler)
    }
  }

  /** 建立连接 */
  connect(token: string) {
    if (!token) return

    this.token = token
    this.allowReconnect = true

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return
    }

    this.clearSocket(false)

    const url = `${WS_BASE_URL}/ws?token=${encodeURIComponent(token)}`

    __DEV__ && console.log('[WS] Connecting to:', url)

    try {
      this.ws = new WebSocket(url)
    } catch (err) {
      __DEV__ && console.error('[WS] Failed to create WebSocket:', err)
      this.scheduleReconnect()
      return
    }

    this.ws.onopen = () => {
      __DEV__ && console.log('[WS] Connected')
      this.reconnectAttempts = 0
      this.emitStatus(true)
      this.startHeartbeat()
    }

    this.ws.onmessage = event => {
      __DEV__ && console.log('[WS] Received:', event.data)
      try {
        const data = JSON.parse(event.data as string)
        // 忽略 pong 响应
        if (data.type === 'pong') return
        this.messageHandlers.forEach(handler => handler(data as WSMessage))
      } catch (err) {
        __DEV__ && console.warn('[WS] Failed to parse message:', event.data)
      }
    }

    this.ws.onclose = event => {
      __DEV__ && console.log('[WS] Disconnected:', event.code, event.reason)
      this.stopHeartbeat()
      this.emitStatus(false)
      this.ws = null
      if (isAuthRejectedClose(event)) {
        this.allowReconnect = false
        this.clearReconnectTimer()
        this.authExpiredHandlers.forEach(handler => handler())
        return
      }
      if (this.allowReconnect && event.code !== 1000) {
        this.scheduleReconnect()
      }
    }

    this.ws.onerror = event => {
      __DEV__ && console.error('[WS] Error:', event)
    }
  }

  /** 主动断开（后台 / 登出），不会自动重连 */
  disconnect() {
    this.allowReconnect = false
    this.clearReconnectTimer()
    this.stopHeartbeat()
    this.reconnectAttempts = 0
    this.clearSocket(true)
    this.emitStatus(false)
  }

  /** 发送消息 */
  sendMessage(payload: SendMessagePayload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      __DEV__ && console.warn('[WS] Cannot send, not connected')
      return false
    }

    const data = JSON.stringify(payload)
    this.ws.send(data)
    __DEV__ && console.log('[WS] Sent:', data)
    return true
  }

  /** 连接状态 */
  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN
  }

  // ---- 内部方法 ----

  private emitStatus(connected: boolean) {
    this.statusHandlers.forEach(handler => handler(connected))
  }

  private clearSocket(close: boolean) {
    const socket = this.ws
    this.ws = null
    if (!socket) return
    socket.onopen = null
    socket.onmessage = null
    socket.onerror = null
    socket.onclose = null
    if (close && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close(1000, 'User disconnected')
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat()
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }))
      }
    }, 30000)
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
  }

  private scheduleReconnect() {
    if (!this.allowReconnect) return
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      __DEV__ && console.warn('[WS] Max reconnect attempts reached')
      return
    }

    this.clearReconnectTimer()
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000)
    this.reconnectAttempts++

    __DEV__ && console.log(`[WS] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`)

    this.reconnectTimer = setTimeout(() => {
      if (this.allowReconnect && this.token) {
        this.connect(this.token)
      }
    }, delay)
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }
}

export default WebSocketService
