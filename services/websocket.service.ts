import { WSMessage, SendMessagePayload } from '@/types/message'

type MessageHandler = (message: WSMessage) => void
type StatusHandler = (connected: boolean) => void

const WS_BASE_URL =
  process.env.EXPO_PUBLIC_WS_URL || process.env.EXPO_PUBLIC_BASE_URL?.replace(/^http/, 'ws')

class WebSocketService {
  private ws: WebSocket | null = null
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private token: string = ''

  // 回调
  private messageHandler: MessageHandler | null = null
  private statusHandler: StatusHandler | null = null

  // 单例
  private static instance: WebSocketService | null = null

  static getInstance(): WebSocketService {
    if (!WebSocketService.instance) {
      WebSocketService.instance = new WebSocketService()
    }
    return WebSocketService.instance
  }

  /** 注册消息回调 */
  onMessage(handler: MessageHandler) {
    this.messageHandler = handler
  }

  /** 注册连接状态回调 */
  onStatusChange(handler: StatusHandler) {
    this.statusHandler = handler
  }

  /** 建立连接 */
  connect(token: string) {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return
    }

    this.token = token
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
      this.statusHandler?.(true)
      // this.startHeartbeat()
    }

    this.ws.onmessage = event => {
      __DEV__ && console.log('[WS] Received:', event.data)
      try {
        const data = JSON.parse(event.data as string)
        // 忽略 pong 响应
        if (data.type === 'pong') return
        this.messageHandler?.(data as WSMessage)
      } catch (err) {
        __DEV__ && console.warn('[WS] Failed to parse message:', event.data)
      }
    }

    this.ws.onclose = event => {
      __DEV__ && console.log('[WS] Disconnected:', event.code, event.reason)
      this.stopHeartbeat()
      this.statusHandler?.(false)
      // 非主动断开时自动重连（code 1000 = 主动正常关闭）
      console.log('event', event)
      // if (event.code !== 1000) {
      //   this.scheduleReconnect()
      // }
    }

    this.ws.onerror = event => {
      __DEV__ && console.error('[WS] Error:', event)
    }
  }

  /** 主动断开 */
  disconnect() {
    this.clearReconnectTimer()
    this.stopHeartbeat()
    this.reconnectAttempts = 0
    if (this.ws) {
      this.ws.close(1000, 'User disconnected')
      this.ws = null
    }
    this.statusHandler?.(false)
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
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      __DEV__ && console.warn('[WS] Max reconnect attempts reached')
      return
    }

    this.clearReconnectTimer()
    // 指数退避: 1s, 2s, 4s, 8s, 16s
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000)
    this.reconnectAttempts++

    __DEV__ && console.log(`[WS] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`)

    this.reconnectTimer = setTimeout(() => {
      if (this.token) {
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
