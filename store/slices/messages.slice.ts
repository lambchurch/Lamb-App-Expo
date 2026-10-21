import { createAction, createSlice, PayloadAction } from '@reduxjs/toolkit'

import { WSMessage } from '@/types/message'

export type UpdateMessagePayload = {
  id: string
  dtype: string
  destination: number
  source: number
  patch: Partial<WSMessage>
}

export const updateMessage = createAction<UpdateMessagePayload>('messages/updateMessage')

interface MessagesState {
  // 按对话 ID 存储消息列表，key 格式: "{dtype}_{destinationId}" 如 "member_123"
  conversations: Record<string, WSMessage[]>
}

const initialState: MessagesState = {
  conversations: {},
}

/** 生成对话 key */
function getChatKey(
  dtype: string,
  destinationId: number | string,
  sourceId?: number | string
): string {
  // 对于私聊，统一用较小的 id 在前保证 key 一致
  if (dtype === 'member' && sourceId !== undefined) {
    const ids = [Number(destinationId), Number(sourceId)].sort((a, b) => a - b)
    return `member_${ids[0]}_${ids[1]}`
  }
  return `${dtype}_${destinationId}`
}

const messagesSlice = createSlice({
  name: 'messages',
  initialState,
  reducers: {
    /** 追加一条消息（WS 收到或本地发送） */
    addMessage: (state, action: PayloadAction<WSMessage & { currentUserId?: number }>) => {
      const msg = action.payload
      // 统一 createdAt 为秒级时间戳（毫秒级 > 1e12 则除以 1000）
      if (msg.createdAt > 1e12) {
        msg.createdAt = Math.floor(msg.createdAt / 1000)
      }
      const chatKey = getChatKey(msg.dtype, msg.destination, msg.source)
      if (!state.conversations[chatKey]) {
        state.conversations[chatKey] = []
      }

      // 通过 id 去重，避免乐观更新后 WS 回传导致重复
      const exists = state.conversations[chatKey].some(m => m.id === msg.id)
      if (!exists) {
        state.conversations[chatKey].push(msg)
      }
    },

    /** 批量设置消息（历史消息加载） */
    setMessages: (state, action: PayloadAction<{ chatKey: string; messages: WSMessage[] }>) => {
      const { chatKey, messages } = action.payload
      // 统一 createdAt 为秒级时间戳
      state.conversations[chatKey] = messages.map(m => ({
        ...m,
        createdAt: m.createdAt > 1e12 ? Math.floor(m.createdAt / 1000) : m.createdAt,
      }))
    },

    /** 向前追加历史消息（加载更多） */
    prependMessages: (state, action: PayloadAction<{ chatKey: string; messages: WSMessage[] }>) => {
      const { chatKey, messages } = action.payload
      // 统一 createdAt 为秒级时间戳
      const normalized = messages.map(m => ({
        ...m,
        createdAt: m.createdAt > 1e12 ? Math.floor(m.createdAt / 1000) : m.createdAt,
      }))
      if (state.conversations[chatKey]) {
        state.conversations[chatKey] = [...normalized, ...state.conversations[chatKey]]
      } else {
        state.conversations[chatKey] = normalized
      }
    },

    /** 清空某个对话的消息 */
    clearConversation: (state, action: PayloadAction<string>) => {
      delete state.conversations[action.payload]
    },

    /** 清空所有消息 */
    clearAllMessages: state => {
      state.conversations = {}
    },
  },
  extraReducers: builder => {
    builder.addCase(updateMessage, (state, action) => {
      const { id, dtype, destination, source, patch } = action.payload
      const chatKey = getChatKey(dtype, destination, source)
      const list = state.conversations[chatKey]
      if (!list) return
      const idx = list.findIndex(m => m.id === id)
      if (idx === -1) return
      const current = list[idx]
      list[idx] = {
        ...current,
        ...patch,
        media: patch.media ? { ...current.media, ...patch.media } : current.media,
        file: patch.file ? { ...current.file, ...patch.file } : current.file,
      }
    })
  },
})

export const { addMessage, setMessages, prependMessages, clearConversation, clearAllMessages } =
  messagesSlice.actions

export { getChatKey }

export default messagesSlice.reducer
