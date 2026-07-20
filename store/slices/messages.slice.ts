import { createSlice, PayloadAction } from '@reduxjs/toolkit'

import { WSMessage } from '@/types/message'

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
      const chatKey = getChatKey(msg.dtype, msg.destination, msg.source)
      __DEV__ &&
        console.log('[addMessage] chatKey:', chatKey, '| msg:', {
          dtype: msg.dtype,
          destination: msg.destination,
          source: msg.source,
        })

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
      state.conversations[chatKey] = messages
    },

    /** 向前追加历史消息（加载更多） */
    prependMessages: (state, action: PayloadAction<{ chatKey: string; messages: WSMessage[] }>) => {
      const { chatKey, messages } = action.payload
      if (state.conversations[chatKey]) {
        state.conversations[chatKey] = [...messages, ...state.conversations[chatKey]]
      } else {
        state.conversations[chatKey] = messages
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
})

export const { addMessage, setMessages, prependMessages, clearConversation, clearAllMessages } =
  messagesSlice.actions

export { getChatKey }

export default messagesSlice.reducer
