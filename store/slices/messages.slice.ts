import { createAction, createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit'

import { userLogout } from './user.slice'

import {
  Conversation,
  clearChatMessages,
  deleteConversationData,
  deleteSelfConversations,
  getConversation,
  isClearedMessage,
  listConversations,
  listMessages,
  listMessagesAround,
  persistChatMessage,
  previewFromMessage,
  setConversationDraft,
  setConversationMuted,
  setConversationPinned,
  updateMessageRecord,
  upsertConversation,
} from '@/services/chat-db'
import { getChatKey } from '@/services/chat-key'
import { getChatDatabaseGeneration } from '@/services/db'
import { friendsApiSlice } from '@/services/friends.service'
import { groupApiSlice } from '@/services/group.service'
import { userApiSlice } from '@/services/user.service'
import { WSMessage, mergeWsMessage } from '@/types/message'
import { friendParty } from '@/utils/friendParty'

export type UpdateMessagePayload = {
  id: string
  dtype: string
  destination: number
  source: number
  patch: Partial<WSMessage>
}

export type AddMessagePayload = WSMessage & {
  currentUserId?: number
  name?: string
  avatar?: string
}

type RootStateLike = {
  messages: MessagesState
  api?: any
}

interface MessagesState {
  conversations: Record<string, WSMessage[]>
  /** 每个会话最后一条文字消息的 signature，以及那条消息的时间 */
  lastTextSignatures: Record<string, { signature: string; createdAt: number }>
  conversationPreviews: Conversation[]
  previewGen: number
  /** 这次登录的历史已经处理完，空列表才表示真的没有会话 */
  historyReady: boolean
  activeChatKey: string | null
  activeChatMeta: { name?: string; avatar?: string } | null
  pendingDrafts: Record<string, string>
  /** 清空位置：这个时间及之前的消息不再进入这个会话。 */
  clearedMessageAt: Record<string, number>
  /** 清空次数。进行中的历史读取如果是旧次数，结果直接丢掉。 */
  clearedEpoch: Record<string, number>
}

const initialState: MessagesState = {
  conversations: {},
  lastTextSignatures: {},
  conversationPreviews: [],
  previewGen: 0,
  historyReady: false,
  activeChatKey: null,
  activeChatMeta: null,
  pendingDrafts: {},
  clearedMessageAt: {},
  clearedEpoch: {},
}

function isKeptMessage(state: MessagesState, chatKey: string, message: WSMessage) {
  const limit = state.clearedMessageAt[chatKey] || 0
  if (!limit) return true
  const createdAt =
    message.createdAt > 1e12 ? Math.floor(message.createdAt / 1000) : message.createdAt
  return createdAt > limit
}

function rememberTextSignature(state: MessagesState, chatKey: string, message: WSMessage) {
  if (!chatKey || message.ctype !== 'text') return
  const signature = message.text?.signature?.trim()
  if (!signature) return
  const createdAt =
    message.createdAt > 1e12 ? Math.floor(message.createdAt / 1000) : message.createdAt
  const current = state.lastTextSignatures[chatKey]
  if (current && current.createdAt > createdAt) return
  state.lastTextSignatures[chatKey] = { signature, createdAt }
}

function rememberTextSignatures(state: MessagesState, chatKey: string, messages: WSMessage[]) {
  messages.forEach(message => rememberTextSignature(state, chatKey, message))
}

let previewWriteGen = 0

function nextPreviewGen() {
  previewWriteGen += 1
  return previewWriteGen
}

function applyPreviews(state: MessagesState, payload: { previews: Conversation[]; gen: number }) {
  if (payload.gen !== previewWriteGen) return
  if (payload.gen < state.previewGen) return
  state.previewGen = payload.gen
  const pending = state.pendingDrafts
  const previews = payload.previews.map(item =>
    Object.prototype.hasOwnProperty.call(pending, item.chatKey)
      ? { ...item, draft: pending[item.chatKey] }
      : item
  )
  Object.entries(pending).forEach(([chatKey, draft]) => {
    if (!draft.trim() || previews.some(item => item.chatKey === chatKey)) return
    const existing = state.conversationPreviews.find(item => item.chatKey === chatKey)
    if (existing) previews.unshift({ ...existing, draft })
  })
  state.conversationPreviews = previews
  previews.forEach(item => {
    if (!item.lastTextSignature) return
    const current = state.lastTextSignatures[item.chatKey]
    if (current && current.createdAt > item.lastTextSignatureAt) return
    state.lastTextSignatures[item.chatKey] = {
      signature: item.lastTextSignature,
      createdAt: item.lastTextSignatureAt,
    }
  })
}

async function readPreviews(
  afterWrite = false,
  attempt = 0
): Promise<{
  previews: Conversation[]
  gen: number
}> {
  const dbGeneration = getChatDatabaseGeneration()
  const gen = afterWrite ? nextPreviewGen() : previewWriteGen
  try {
    const previews = await listConversations()
    if (dbGeneration !== getChatDatabaseGeneration() && attempt < 3) {
      return readPreviews(afterWrite, attempt + 1)
    }
    return { previews, gen }
  } catch (err) {
    if (dbGeneration !== getChatDatabaseGeneration() && attempt < 3) {
      return readPreviews(afterWrite, attempt + 1)
    }
    throw err
  }
}

function mergeSyncedMessages(state: MessagesState, incoming?: WSMessage[]) {
  if (!incoming?.length) return
  const grouped = new Map<string, WSMessage[]>()
  incoming.forEach(raw => {
    if (!raw?.id) return
    const message: WSMessage = {
      ...raw,
      createdAt: raw.createdAt > 1e12 ? Math.floor(raw.createdAt / 1000) : raw.createdAt,
    }
    const chatKey = getChatKey(message.dtype, message.destination, message.source)
    if (!isKeptMessage(state, chatKey, message)) return
    const list = grouped.get(chatKey)
    if (list) list.push(message)
    else grouped.set(chatKey, [message])
  })
  grouped.forEach((msgs, chatKey) => {
    const existing = state.conversations[chatKey]
    if (!existing) return
    const next = existing.slice()
    let changed = false
    msgs.forEach(message => {
      if (!message.id) return
      const idx = next.findIndex(item => item.id === message.id)
      if (idx === -1) {
        next.push(message)
        changed = true
        return
      }
      const merged = mergeWsMessage(next[idx], message)
      if (merged !== next[idx]) {
        next[idx] = merged
        changed = true
      }
    })
    if (!changed) return
    state.conversations[chatKey] = next.sort((a, b) => a.createdAt - b.createdAt)
    rememberTextSignatures(state, chatKey, state.conversations[chatKey])
  })
}

function bumpPreview(
  state: MessagesState,
  input: {
    chatKey: string
    dtype: string
    peerId: number
    lastMessage?: string
    lastTime?: number
    name?: string
    avatar?: string
  }
) {
  const now = input.lastTime || Math.floor(Date.now() / 1000)
  state.previewGen = nextPreviewGen()
  const idx = state.conversationPreviews.findIndex(item => item.chatKey === input.chatKey)
  const current =
    idx === -1
      ? {
          chatKey: input.chatKey,
          dtype: input.dtype,
          peerId: input.peerId,
          name: input.name || '',
          avatar: input.avatar || '',
          lastMessage: input.lastMessage || '',
          lastTime: now,
          unread: 0,
          pinned: false,
          muted: false,
          updatedAt: now,
          draft: '',
          lastTextSignature: '',
          lastTextSignatureAt: 0,
        }
      : {
          ...state.conversationPreviews[idx],
          lastMessage: input.lastMessage || state.conversationPreviews[idx].lastMessage,
          lastTime: Math.max(now, state.conversationPreviews[idx].lastTime),
          name: input.name || state.conversationPreviews[idx].name,
          avatar: input.avatar || state.conversationPreviews[idx].avatar,
          updatedAt: now,
        }
  const rest =
    idx === -1 ? state.conversationPreviews : state.conversationPreviews.filter((_, i) => i !== idx)
  const pinned = rest.filter(item => item.pinned)
  const unpinned = rest.filter(item => !item.pinned)
  state.conversationPreviews = current.pinned
    ? [current, ...pinned, ...unpinned]
    : [...pinned, current, ...unpinned]
}

const applyMessagePatch = createAction<UpdateMessagePayload>('messages/applyMessagePatch')

function currentUserIdFromState(state: RootStateLike) {
  return userApiSlice.endpoints.getUserInfo.select()(state as any)?.data?.data?.userId as
    number | undefined
}

let refreshingFriends: Promise<void> | null = null
let refreshingGroups: Promise<void> | null = null
const peerRefreshAt = new Map<string, number>()

function usableName(name?: string) {
  const value = name?.trim()
  if (!value || value === '好友' || value === '群聊') return ''
  return value
}

function refreshFriendsList(dispatch: (action: any) => { unwrap: () => Promise<unknown> }) {
  if (!refreshingFriends) {
    refreshingFriends = dispatch(
      friendsApiSlice.endpoints.getFriendsList.initiate(undefined, { forceRefetch: true })
    )
      .unwrap()
      .then(() => undefined)
      .catch(err => {
        __DEV__ && console.warn('[friends] refresh failed', err)
      })
      .finally(() => {
        refreshingFriends = null
      })
  }
  return refreshingFriends
}

function refreshGroupsList(dispatch: (action: any) => { unwrap: () => Promise<unknown> }) {
  if (!refreshingGroups) {
    refreshingGroups = dispatch(
      groupApiSlice.endpoints.getGroupList.initiate(undefined, { forceRefetch: true })
    )
      .unwrap()
      .then(() => undefined)
      .catch(err => {
        __DEV__ && console.warn('[groups] refresh failed', err)
      })
      .finally(() => {
        refreshingGroups = null
      })
  }
  return refreshingGroups
}

/** 对方不在当前好友或群列表缓存里时拉一次对应列表。短时间里同一个会话只拉一次。 */
async function ensurePeerMeta(
  dispatch: (action: any) => { unwrap: () => Promise<unknown> },
  getState: () => RootStateLike,
  dtype: string,
  peerId: number,
  knownName?: string
) {
  if ((dtype !== 'member' && dtype !== 'group') || usableName(knownName) || !peerId) {
    return resolvePeerMeta(getState(), dtype, peerId)
  }
  const key = `${dtype}:${peerId}`
  const last = peerRefreshAt.get(key) || 0
  const refreshing = dtype === 'member' ? refreshingFriends : refreshingGroups
  if (Date.now() - last >= 15000) {
    peerRefreshAt.set(key, Date.now())
    if (dtype === 'member') await refreshFriendsList(dispatch)
    else await refreshGroupsList(dispatch)
  } else if (refreshing) {
    await refreshing
  }
  return resolvePeerMeta(getState(), dtype, peerId)
}

function resolvePeerMeta(state: RootStateLike, dtype: string, peerId: number) {
  if (dtype === 'member') {
    const friends = friendsApiSlice.endpoints.getFriendsList.select()(state as any)?.data?.data
    const selfId = currentUserIdFromState(state)
    const found = Array.isArray(friends)
      ? friends.find((item: any) => {
          const user = friendParty(item, selfId)
          return Number(user?.id ?? user?.userId) === Number(peerId)
        })
      : null
    const user = found ? friendParty(found, selfId) : null
    if (user) {
      return {
        name: user.displayName || user.nickname || '',
        avatar: user.avatar || '',
      }
    }
  } else {
    const groups = groupApiSlice.endpoints.getGroupList.select()(state as any)?.data?.data
    const found = Array.isArray(groups)
      ? groups.find((item: any) => Number(item?.id) === Number(peerId))
      : null
    if (found) {
      return {
        name: found.name || '',
        avatar: found.avatar || '',
      }
    }
  }
  return { name: '', avatar: '' }
}

function peerIdFromMessage(message: WSMessage, currentUserId?: number) {
  if (message.dtype !== 'member') return message.destination
  if (currentUserId != null && message.source === currentUserId) return message.destination
  if (currentUserId != null && message.destination === currentUserId) return message.source
  return message.source
}

export const addMessage = createAsyncThunk(
  'messages/addMessage',
  async (payload: AddMessagePayload, { dispatch, getState }) => {
    const { name, avatar, currentUserId: payloadUserId, ...raw } = payload
    const message: WSMessage = { ...raw }
    if (message.createdAt > 1e12) {
      message.createdAt = Math.floor(message.createdAt / 1000)
    }
    const state = getState() as RootStateLike
    const currentUserId = payloadUserId ?? currentUserIdFromState(state)
    const chatKey = getChatKey(message.dtype, message.destination, message.source)
    if (await isClearedMessage(chatKey, message.id, message.createdAt)) {
      return { previews: state.messages.conversationPreviews, gen: state.messages.previewGen }
    }
    dispatch(addMessageInMemory(message))
    const peerId = peerIdFromMessage(message, currentUserId)
    const existing = state.messages.conversationPreviews.find(item => item.chatKey === chatKey)
    const activeMeta =
      state.messages.activeChatKey === chatKey ? state.messages.activeChatMeta : null
    const isSelf =
      message.dtype === 'member' &&
      currentUserId != null &&
      Number(peerId) === Number(currentUserId)
    const knownName = usableName(name) || usableName(activeMeta?.name) || usableName(existing?.name)
    const resolved = isSelf
      ? { name: '', avatar: '' }
      : await ensurePeerMeta(
          dispatch,
          getState as () => RootStateLike,
          message.dtype,
          peerId,
          knownName
        )

    try {
      await persistChatMessage({
        message,
        currentUserId,
        activeChatKey: (getState() as RootStateLike).messages.activeChatKey,
        name: knownName || resolved.name,
        avatar: avatar || activeMeta?.avatar || existing?.avatar || resolved.avatar,
      })
      return await readPreviews(true)
    } catch (err) {
      __DEV__ && console.warn('[chat-db] persist message failed', err)
      return { previews: state.messages.conversationPreviews, gen: state.messages.previewGen }
    }
  }
)

export const updateMessage = createAsyncThunk(
  'messages/updateMessage',
  async (payload: UpdateMessagePayload, { dispatch }) => {
    dispatch(applyMessagePatch(payload))
    const keys = Object.keys(payload.patch || {})
    const progressOnly = keys.length === 1 && keys[0] === 'uploadProgress'
    if (payload.id && !progressOnly) {
      try {
        await updateMessageRecord(payload.id, payload.patch)
      } catch (err) {
        __DEV__ && console.warn('[chat-db] update message failed', err)
      }
    }
    return payload
  }
)

/** 好友或群列表更新后，把还没有名字的会话补上资料。 */
export const backfillConversationProfiles = createAsyncThunk(
  'messages/backfillProfiles',
  async (_, { getState }) => {
    let conversations: Conversation[]
    try {
      conversations = await listConversations()
    } catch (err) {
      __DEV__ && console.warn('[friends] backfill skipped', err)
      return null
    }
    const state = getState() as RootStateLike
    let changed = false
    for (const item of conversations) {
      if ((item.dtype !== 'member' && item.dtype !== 'group') || usableName(item.name)) continue
      const meta = resolvePeerMeta(state, item.dtype, item.peerId)
      if (!usableName(meta.name) && !meta.avatar) continue
      await upsertConversation({
        chatKey: item.chatKey,
        dtype: item.dtype,
        peerId: item.peerId,
        name: meta.name,
        avatar: meta.avatar,
        lastMessage: item.lastMessage,
        lastTime: item.lastTime,
      })
      changed = true
    }
    if (!changed) return null
    return readPreviews(true)
  }
)

export const loadConversationPreviews = createAsyncThunk(
  'messages/loadConversationPreviews',
  async (_, { getState, dispatch }) => {
    const selfId = currentUserIdFromState(getState() as RootStateLike)
    if (selfId != null) {
      const keys = await deleteSelfConversations(selfId)
      keys.forEach(chatKey => dispatch(clearConversation(chatKey)))
    }
    return readPreviews(true)
  }
)

export const saveChatDraft = createAsyncThunk(
  'messages/saveChatDraft',
  async (input: {
    chatKey: string
    dtype: string
    peerId: number
    name?: string
    avatar?: string
    draft: string
  }) => {
    const draft = input.draft.trim() ? input.draft : ''
    await setConversationDraft({ ...input, draft })
    return readPreviews(true)
  }
)

/** 把离线历史按私聊 / 群聊写入本地，并累计未读 */
export const syncHistoryMessages = createAsyncThunk(
  'messages/syncHistory',
  async (messages: WSMessage[], { getState, dispatch }) => {
    const list = Array.isArray(messages) ? messages : []
    if (!list.length) {
      return { ...(await readPreviews(true)), syncedMessages: [] as WSMessage[] }
    }

    const state = getState() as RootStateLike
    const currentUserId = currentUserIdFromState(state)
    const knownChats = new Set((await listConversations()).map(item => item.chatKey))
    const sorted = [...list].sort((a, b) => {
      const aTime = a.createdAt > 1e12 ? Math.floor(a.createdAt / 1000) : a.createdAt
      const bTime = b.createdAt > 1e12 ? Math.floor(b.createdAt / 1000) : b.createdAt
      return aTime - bTime
    })
    const syncedMessages: WSMessage[] = []

    for (const raw of sorted) {
      if (!raw?.id) continue
      const message: WSMessage = { ...raw }
      if (message.createdAt > 1e12) {
        message.createdAt = Math.floor(message.createdAt / 1000)
      }
      const chatKey = getChatKey(message.dtype, message.destination, message.source)
      const peerId = peerIdFromMessage(message, currentUserId)
      const latest = getState() as RootStateLike
      const existing = latest.messages.conversationPreviews.find(item => item.chatKey === chatKey)
      const isSelf =
        message.dtype === 'member' &&
        currentUserId != null &&
        Number(peerId) === Number(currentUserId)
      const resolved = isSelf
        ? { name: '', avatar: '' }
        : await ensurePeerMeta(
            dispatch,
            getState as () => RootStateLike,
            message.dtype,
            peerId,
            existing?.name
          )
      const saved = await persistChatMessage({
        message,
        currentUserId,
        activeChatKey: (getState() as RootStateLike).messages.activeChatKey,
        name: usableName(existing?.name) || resolved.name,
        avatar: existing?.avatar || resolved.avatar,
        countUnread: knownChats.has(chatKey),
      })
      if (saved.skipped) continue
      syncedMessages.push(message)
    }

    return { ...(await readPreviews(true)), syncedMessages }
  }
)

export const loadChatHistory = createAsyncThunk(
  'messages/loadChatHistory',
  async (chatKey: string, { getState }) => ({
    chatKey,
    epoch: (getState() as RootStateLike).messages.clearedEpoch[chatKey] || 0,
    messages: await listMessages(chatKey),
  })
)

export const loadOlderMessages = createAsyncThunk(
  'messages/loadOlderMessages',
  async ({ chatKey, before }: { chatKey: string; before: number }, { getState }) => ({
    chatKey,
    epoch: (getState() as RootStateLike).messages.clearedEpoch[chatKey] || 0,
    messages: await listMessages(chatKey, { before }),
  })
)

export const loadMessagesAround = createAsyncThunk(
  'messages/loadMessagesAround',
  async ({ chatKey, createdAt }: { chatKey: string; createdAt: number }, { getState }) => ({
    chatKey,
    epoch: (getState() as RootStateLike).messages.clearedEpoch[chatKey] || 0,
    messages: await listMessagesAround(chatKey, createdAt),
  })
)

export const openChat = createAsyncThunk(
  'messages/openChat',
  async (
    input: { chatKey: string; dtype: string; peerId: number; name?: string; avatar?: string },
    { dispatch, getState }
  ) => {
    const selfId = currentUserIdFromState(getState() as RootStateLike)
    if (input.dtype === 'member' && selfId != null && Number(input.peerId) === Number(selfId)) {
      const keys = await deleteSelfConversations(selfId)
      keys.forEach(chatKey => dispatch(clearConversation(chatKey)))
      return await readPreviews(true)
    }
    dispatch(
      setActiveChat({
        chatKey: input.chatKey,
        name: input.name,
        avatar: input.avatar,
      })
    )
    dispatch(
      ensureConversationPreview({
        chatKey: input.chatKey,
        dtype: input.dtype,
        peerId: input.peerId,
        name: input.name,
        avatar: input.avatar,
      })
    )
    const existing = await getConversation(input.chatKey)
    await upsertConversation({
      chatKey: input.chatKey,
      dtype: input.dtype,
      peerId: input.peerId,
      name: input.name,
      avatar: input.avatar,
      lastTime: existing?.lastTime || Math.floor(Date.now() / 1000),
      unread: 0,
    })
    await dispatch(loadChatHistory(input.chatKey)).unwrap()
    return await readPreviews(true)
  }
)

export const closeChat = createAsyncThunk(
  'messages/closeChat',
  async (chatKey: string | undefined, { dispatch, getState }) => {
    const active = (getState() as RootStateLike).messages.activeChatKey
    if (!chatKey || active === chatKey) {
      dispatch(setActiveChat({ chatKey: null }))
    }
  }
)

export const toggleConversationPinned = createAsyncThunk(
  'messages/togglePinned',
  async (chatKey: string, { getState }) => {
    const current = (getState() as RootStateLike).messages.conversationPreviews.find(
      item => item.chatKey === chatKey
    )
    await setConversationPinned(chatKey, !current?.pinned)
    return await readPreviews(true)
  }
)

export const setConversationPin = createAsyncThunk(
  'messages/setPinned',
  async (
    input: {
      chatKey: string
      pinned: boolean
      dtype?: string
      peerId?: number
      name?: string
      avatar?: string
    },
    { getState }
  ) => {
    const existing =
      (getState() as RootStateLike).messages.conversationPreviews.find(
        item => item.chatKey === input.chatKey
      ) || (await getConversation(input.chatKey))

    if (!existing) {
      await upsertConversation({
        chatKey: input.chatKey,
        dtype: input.dtype || 'member',
        peerId: input.peerId ?? 0,
        name: input.name || '',
        avatar: input.avatar || '',
        lastMessage: '',
        lastTime: Math.floor(Date.now() / 1000),
        unread: 0,
      })
    }

    await setConversationPinned(input.chatKey, input.pinned)
    return await readPreviews(true)
  }
)

export const toggleConversationMuted = createAsyncThunk(
  'messages/toggleMuted',
  async (chatKey: string, { getState }) => {
    const current = (getState() as RootStateLike).messages.conversationPreviews.find(
      item => item.chatKey === chatKey
    )
    await setConversationMuted(chatKey, !current?.muted)
    return await readPreviews(true)
  }
)

export const removeConversation = createAsyncThunk(
  'messages/removeConversation',
  async (chatKey: string, { dispatch }) => {
    await deleteConversationData(chatKey)
    dispatch(clearConversation(chatKey))
    return await readPreviews(true)
  }
)

export const clearChatHistory = createAsyncThunk(
  'messages/clearChatHistory',
  async (chatKey: string, { dispatch }) => {
    const boundary = await clearChatMessages(chatKey)
    dispatch(
      clearConversationMessages({
        chatKey,
        clearedMessageAt: boundary.createdAt,
      })
    )
    return await readPreviews(true)
  }
)

const messagesSlice = createSlice({
  name: 'messages',
  initialState,
  reducers: {
    addMessageInMemory: (state, action: PayloadAction<WSMessage>) => {
      const msg = action.payload
      if (msg.createdAt > 1e12) {
        msg.createdAt = Math.floor(msg.createdAt / 1000)
      }
      const chatKey = getChatKey(msg.dtype, msg.destination, msg.source)
      if (!isKeptMessage(state, chatKey, msg)) return
      if (!state.conversations[chatKey]) {
        state.conversations[chatKey] = []
      }
      const list = state.conversations[chatKey]
      const idx = list.findIndex(item => item.id === msg.id)
      if (idx === -1) {
        list.push(msg)
      } else {
        const merged = mergeWsMessage(list[idx], msg)
        if (merged !== list[idx]) list[idx] = merged
      }
      const saved = idx === -1 ? list[list.length - 1] : list[idx]
      rememberTextSignature(state, chatKey, saved)
    },
    setMessages: (state, action: PayloadAction<{ chatKey: string; messages: WSMessage[] }>) => {
      const { chatKey, messages } = action.payload
      state.conversations[chatKey] = messages
        .filter(message => isKeptMessage(state, chatKey, message))
        .map(m => ({
          ...m,
          createdAt: m.createdAt > 1e12 ? Math.floor(m.createdAt / 1000) : m.createdAt,
        }))
      rememberTextSignatures(state, chatKey, state.conversations[chatKey])
    },
    prependMessages: (state, action: PayloadAction<{ chatKey: string; messages: WSMessage[] }>) => {
      const { chatKey, messages } = action.payload
      const normalized = messages
        .filter(message => isKeptMessage(state, chatKey, message))
        .map(m => ({
          ...m,
          createdAt: m.createdAt > 1e12 ? Math.floor(m.createdAt / 1000) : m.createdAt,
        }))
      if (state.conversations[chatKey]) {
        state.conversations[chatKey] = [...normalized, ...state.conversations[chatKey]]
      } else {
        state.conversations[chatKey] = normalized
      }
      rememberTextSignatures(state, chatKey, state.conversations[chatKey])
    },
    clearConversation: (state, action: PayloadAction<string>) => {
      delete state.conversations[action.payload]
      delete state.lastTextSignatures[action.payload]
    },
    clearConversationMessages: (
      state,
      action: PayloadAction<{ chatKey: string; clearedMessageAt: number }>
    ) => {
      const { chatKey, clearedMessageAt } = action.payload
      state.conversations[chatKey] = []
      state.clearedEpoch[chatKey] = (state.clearedEpoch[chatKey] || 0) + 1
      if (clearedMessageAt) state.clearedMessageAt[chatKey] = clearedMessageAt
    },
    clearAllMessages: state => {
      state.conversations = {}
      state.lastTextSignatures = {}
      state.conversationPreviews = []
      state.clearedMessageAt = {}
      state.clearedEpoch = {}
      state.previewGen = nextPreviewGen()
      state.activeChatKey = null
      state.activeChatMeta = null
    },
    setHistoryReady: (state, action: PayloadAction<boolean>) => {
      state.historyReady = action.payload
    },
    setActiveChat: (
      state,
      action: PayloadAction<{ chatKey: string | null; name?: string; avatar?: string }>
    ) => {
      state.activeChatKey = action.payload.chatKey
      state.activeChatMeta = action.payload.chatKey
        ? { name: action.payload.name, avatar: action.payload.avatar }
        : null
    },
    ensureConversationPreview: (
      state,
      action: PayloadAction<{
        chatKey: string
        dtype: string
        peerId: number
        name?: string
        avatar?: string
      }>
    ) => {
      const { chatKey, dtype, peerId, name, avatar } = action.payload
      const idx = state.conversationPreviews.findIndex(item => item.chatKey === chatKey)
      const now = Math.floor(Date.now() / 1000)
      state.previewGen = nextPreviewGen()
      if (idx === -1) {
        state.conversationPreviews.unshift({
          chatKey,
          dtype,
          peerId,
          name: name || '',
          avatar: avatar || '',
          lastMessage: '',
          lastTime: now,
          unread: 0,
          pinned: false,
          muted: false,
          updatedAt: now,
          draft: '',
          lastTextSignature: '',
          lastTextSignatureAt: 0,
        })
        return
      }
      const current = state.conversationPreviews[idx]
      state.conversationPreviews[idx] = {
        ...current,
        name: name || current.name,
        avatar: avatar || current.avatar,
        unread: 0,
      }
    },
  },
  extraReducers: builder => {
    builder.addCase(addMessage.pending, (state, action) => {
      const raw = action.meta.arg
      const message: WSMessage = { ...raw }
      if (message.createdAt > 1e12) {
        message.createdAt = Math.floor(message.createdAt / 1000)
      }
      const currentUserId = raw.currentUserId
      if (
        message.dtype === 'member' &&
        currentUserId != null &&
        Number(message.source) === Number(currentUserId) &&
        Number(message.destination) === Number(currentUserId)
      ) {
        return
      }
      bumpPreview(state, {
        chatKey: getChatKey(message.dtype, message.destination, message.source),
        dtype: message.dtype,
        peerId: peerIdFromMessage(message, currentUserId),
        lastMessage: previewFromMessage(message),
        lastTime: message.createdAt,
        name: raw.name,
        avatar: raw.avatar,
      })
    })
    builder.addCase(applyMessagePatch, (state, action) => {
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
    builder.addCase(addMessage.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
    })
    builder.addCase(loadConversationPreviews.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
    })
    builder.addCase(saveChatDraft.pending, (state, action) => {
      const draft = action.meta.arg.draft.trim() ? action.meta.arg.draft : ''
      const { chatKey, dtype, peerId, name, avatar } = action.meta.arg
      state.pendingDrafts[chatKey] = draft
      const idx = state.conversationPreviews.findIndex(item => item.chatKey === chatKey)
      if (idx === -1) {
        if (!draft) return
        const now = Math.floor(Date.now() / 1000)
        state.conversationPreviews.unshift({
          chatKey,
          dtype,
          peerId,
          name: name || '',
          avatar: avatar || '',
          lastMessage: '',
          lastTime: now,
          unread: 0,
          pinned: false,
          muted: false,
          updatedAt: now,
          draft,
          lastTextSignature: '',
          lastTextSignatureAt: 0,
        })
        return
      }
      state.conversationPreviews[idx] = { ...state.conversationPreviews[idx], draft }
    })
    builder.addCase(saveChatDraft.fulfilled, (state, action) => {
      const saved = action.meta.arg.draft.trim() ? action.meta.arg.draft : ''
      if (state.pendingDrafts[action.meta.arg.chatKey] === saved) {
        delete state.pendingDrafts[action.meta.arg.chatKey]
      }
      applyPreviews(state, action.payload)
    })
    builder.addCase(backfillConversationProfiles.fulfilled, (state, action) => {
      if (action.payload) applyPreviews(state, action.payload)
    })
    builder.addCase(syncHistoryMessages.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
      mergeSyncedMessages(state, action.payload.syncedMessages)
    })
    builder.addCase(openChat.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
    })
    builder.addCase(toggleConversationPinned.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
    })
    builder.addCase(setConversationPin.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
    })
    builder.addCase(toggleConversationMuted.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
    })
    builder.addCase(removeConversation.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
    })
    builder.addCase(clearChatHistory.fulfilled, (state, action) => {
      applyPreviews(state, action.payload)
    })
    builder.addCase(loadChatHistory.fulfilled, (state, action) => {
      const { chatKey, messages, epoch } = action.payload
      if ((state.clearedEpoch[chatKey] || 0) !== epoch) return
      const existing = state.conversations[chatKey] || []
      const merged = new Map<string, WSMessage>()
      messages.forEach(m => {
        if (m.id && isKeptMessage(state, chatKey, m)) merged.set(m.id, m)
      })
      existing.forEach(m => {
        if (m.id && isKeptMessage(state, chatKey, m)) merged.set(m.id, m)
      })
      state.conversations[chatKey] = Array.from(merged.values()).sort(
        (a, b) => a.createdAt - b.createdAt
      )
      rememberTextSignatures(state, chatKey, state.conversations[chatKey])
    })
    builder.addCase(loadMessagesAround.fulfilled, (state, action) => {
      const { chatKey, messages, epoch } = action.payload
      if ((state.clearedEpoch[chatKey] || 0) !== epoch) return
      const existing = state.conversations[chatKey] || []
      const merged = new Map<string, WSMessage>()
      existing.forEach(message => {
        if (message.id && isKeptMessage(state, chatKey, message)) merged.set(message.id, message)
      })
      messages.forEach(message => {
        if (message.id && isKeptMessage(state, chatKey, message)) merged.set(message.id, message)
      })
      state.conversations[chatKey] = Array.from(merged.values()).sort(
        (a, b) => a.createdAt - b.createdAt
      )
      rememberTextSignatures(state, chatKey, state.conversations[chatKey])
    })
    builder.addCase(loadOlderMessages.fulfilled, (state, action) => {
      const { chatKey, messages, epoch } = action.payload
      if ((state.clearedEpoch[chatKey] || 0) !== epoch) return
      if (!messages.length) return
      const existing = state.conversations[chatKey] || []
      const ids = new Set(existing.map(m => m.id))
      const incoming = messages.filter(
        m => m.id && !ids.has(m.id) && isKeptMessage(state, chatKey, m)
      )
      state.conversations[chatKey] = [...incoming, ...existing]
      rememberTextSignatures(state, chatKey, state.conversations[chatKey])
    })
    builder.addCase(userLogout.fulfilled, () => ({
      ...initialState,
      previewGen: nextPreviewGen(),
    }))
    builder.addCase(userLogout.rejected, () => ({
      ...initialState,
      previewGen: nextPreviewGen(),
    }))
  },
})

export const {
  addMessageInMemory,
  setMessages,
  prependMessages,
  clearConversation,
  clearConversationMessages,
  clearAllMessages,
  setHistoryReady,
  setActiveChat,
  ensureConversationPreview,
} = messagesSlice.actions

export { getChatKey }

export default messagesSlice.reducer
