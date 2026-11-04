import { getChatKey } from './chat-key'
import { getChatDatabase } from './db'

import { WSMessage } from '@/types/message'

type ConversationRow = {
  chat_key: string
  dtype: string
  peer_id: number
  name: string
  avatar: string
  last_message: string
  last_time: number
  unread: number
  pinned: number
  muted: number
  updated_at: number
  draft: string
}

type MessageRow = {
  id: string
  chat_key: string
  created_at: number
  source: number
  dtype: string
  destination: number
  ctype: WSMessage['ctype']
  payload: string
  upload_status: WSMessage['uploadStatus'] | null
  upload_progress: number | null
}

export type Conversation = {
  chatKey: string
  dtype: string
  peerId: number
  name: string
  avatar: string
  lastMessage: string
  lastTime: number
  unread: number
  pinned: boolean
  muted: boolean
  updatedAt: number
  draft: string
}

export type UpsertConversationInput = {
  chatKey: string
  dtype: string
  peerId: number
  name?: string
  avatar?: string
  lastMessage?: string
  lastTime?: number
  unread?: number
}

function nowSec() {
  return Math.floor(Date.now() / 1000)
}

function normalizeCreatedAt(value: number) {
  return value > 1e12 ? Math.floor(value / 1000) : value
}

function mapConversation(row: ConversationRow): Conversation {
  return {
    chatKey: row.chat_key,
    dtype: row.dtype,
    peerId: row.peer_id,
    name: row.name,
    avatar: row.avatar,
    lastMessage: row.last_message,
    lastTime: row.last_time,
    unread: row.unread,
    pinned: row.pinned === 1,
    muted: row.muted === 1,
    updatedAt: row.updated_at,
    draft: row.draft || '',
  }
}

function serializePayload(message: WSMessage) {
  return JSON.stringify({
    quoteId: message.quoteId,
    text: message.text,
    voice: message.voice,
    media: message.media,
    file: message.file,
    link: message.link,
    extra: message.extra,
  })
}

function deserializePayload(raw: string): Partial<WSMessage> {
  try {
    return JSON.parse(raw) || {}
  } catch {
    return {}
  }
}

function rowToMessage(row: MessageRow): WSMessage {
  const payload = deserializePayload(row.payload)
  return {
    id: row.id,
    createdAt: row.created_at,
    source: row.source,
    dtype: row.dtype as WSMessage['dtype'],
    destination: row.destination,
    ctype: row.ctype,
    quoteId: payload.quoteId,
    text: payload.text,
    voice: payload.voice,
    media: payload.media,
    file: payload.file,
    link: payload.link,
    extra: payload.extra,
    uploadStatus: row.upload_status || undefined,
    uploadProgress: row.upload_progress ?? undefined,
  }
}

export function previewFromMessage(message: WSMessage): string {
  if (message.ctype === 'text') return message.text?.content?.trim() || '[文本]'
  if (message.ctype === 'voice') return '[语音]'
  if (message.ctype === 'link') return message.link?.title || '[链接]'
  if (message.ctype === 'file') return message.file?.name ? `[文件] ${message.file.name}` : '[文件]'
  if (message.ctype === 'media') {
    if (message.media?.type === 'video') return '[视频]'
    return '[图片]'
  }
  return '[消息]'
}

export function chatKeyFromMessage(message: WSMessage) {
  return getChatKey(message.dtype, message.destination, message.source)
}

export async function listConversations(): Promise<Conversation[]> {
  const db = await getChatDatabase()
  const rows = await db.getAllAsync<ConversationRow>(
    'SELECT * FROM conversations ORDER BY pinned DESC, last_time DESC'
  )
  return rows.map(mapConversation)
}

export async function getConversation(chatKey: string): Promise<Conversation | null> {
  const db = await getChatDatabase()
  const row = await db.getFirstAsync<ConversationRow>(
    'SELECT * FROM conversations WHERE chat_key = ?',
    chatKey
  )
  return row ? mapConversation(row) : null
}

export async function setConversationDraft(input: {
  chatKey: string
  dtype: string
  peerId: number
  name?: string
  avatar?: string
  draft: string
}) {
  const db = await getChatDatabase()
  const updatedAt = nowSec()
  const draft = input.draft.trim() ? input.draft : ''
  await db.runAsync(
    `INSERT INTO conversations (
        chat_key, dtype, peer_id, name, avatar, last_message, last_time, unread, pinned, muted, updated_at, draft
      ) VALUES (?, ?, ?, ?, ?, '', ?, 0, 0, 0, ?, ?)
      ON CONFLICT(chat_key) DO UPDATE SET
        draft = excluded.draft,
        name = CASE WHEN excluded.name != '' THEN excluded.name ELSE conversations.name END,
        avatar = CASE WHEN excluded.avatar != '' THEN excluded.avatar ELSE conversations.avatar END`,
    input.chatKey,
    input.dtype,
    input.peerId,
    input.name || '',
    input.avatar || '',
    updatedAt,
    updatedAt,
    draft
  )
}

export async function upsertConversation(input: UpsertConversationInput) {
  const db = await getChatDatabase()
  const updatedAt = nowSec()
  const unread = input.unread ?? null
  await db.runAsync(
    `INSERT INTO conversations (
        chat_key, dtype, peer_id, name, avatar, last_message, last_time, unread, pinned, muted, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
      ON CONFLICT(chat_key) DO UPDATE SET
        dtype = excluded.dtype,
        peer_id = excluded.peer_id,
        name = CASE WHEN excluded.name != '' THEN excluded.name ELSE conversations.name END,
        avatar = CASE WHEN excluded.avatar != '' THEN excluded.avatar ELSE conversations.avatar END,
        last_message = CASE WHEN excluded.last_message != '' THEN excluded.last_message ELSE conversations.last_message END,
        last_time = CASE WHEN excluded.last_time > conversations.last_time THEN excluded.last_time ELSE conversations.last_time END,
        unread = CASE WHEN ? IS NOT NULL THEN ? ELSE conversations.unread END,
        updated_at = excluded.updated_at`,
    input.chatKey,
    input.dtype,
    input.peerId,
    input.name || '',
    input.avatar || '',
    input.lastMessage || '',
    input.lastTime ?? 0,
    unread ?? 0,
    updatedAt,
    unread,
    unread
  )
}

export async function setConversationPinned(chatKey: string, pinned: boolean) {
  const db = await getChatDatabase()
  await db.runAsync(
    'UPDATE conversations SET pinned = ?, updated_at = ? WHERE chat_key = ?',
    pinned ? 1 : 0,
    nowSec(),
    chatKey
  )
}

export async function setConversationMuted(chatKey: string, muted: boolean) {
  const db = await getChatDatabase()
  await db.runAsync(
    'UPDATE conversations SET muted = ?, updated_at = ? WHERE chat_key = ?',
    muted ? 1 : 0,
    nowSec(),
    chatKey
  )
}

export async function setConversationUnread(chatKey: string, unread: number) {
  const db = await getChatDatabase()
  await db.runAsync(
    'UPDATE conversations SET unread = ?, updated_at = ? WHERE chat_key = ?',
    Math.max(0, unread),
    nowSec(),
    chatKey
  )
}

export async function bumpConversationUnread(chatKey: string) {
  const db = await getChatDatabase()
  await db.runAsync(
    'UPDATE conversations SET unread = unread + 1, updated_at = ? WHERE chat_key = ?',
    nowSec(),
    chatKey
  )
}

export async function insertMessage(message: WSMessage, chatKey = chatKeyFromMessage(message)) {
  if (!message.id) return false
  const db = await getChatDatabase()
  const createdAt = normalizeCreatedAt(message.createdAt)
  const result = await db.runAsync(
    `INSERT OR IGNORE INTO messages (
        id, chat_key, created_at, source, dtype, destination, ctype, payload, upload_status, upload_progress
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    message.id,
    chatKey,
    createdAt,
    message.source,
    message.dtype,
    message.destination,
    message.ctype,
    serializePayload(message),
    message.uploadStatus ?? null,
    message.uploadProgress ?? null
  )
  return result.changes > 0
}

export async function updateMessageRecord(id: string, patch: Partial<WSMessage>) {
  const db = await getChatDatabase()
  const current = await db.getFirstAsync<MessageRow>('SELECT * FROM messages WHERE id = ?', id)
  if (!current) return
  const existing = rowToMessage(current)
  const merged: WSMessage = { ...existing, ...patch }
  if (patch.media) merged.media = { ...existing.media, ...patch.media }
  if (patch.file) merged.file = { ...existing.file, ...patch.file }
  await db.runAsync(
    `UPDATE messages SET
        payload = ?,
        upload_status = ?,
        upload_progress = ?,
        ctype = ?,
        source = ?,
        destination = ?,
        dtype = ?
      WHERE id = ?`,
    serializePayload(merged),
    merged.uploadStatus ?? null,
    merged.uploadProgress ?? null,
    merged.ctype,
    merged.source,
    merged.destination,
    merged.dtype,
    id
  )
}

export async function listMessagesAround(
  chatKey: string,
  createdAt: number,
  padding = 40
): Promise<WSMessage[]> {
  const db = await getChatDatabase()
  const older = await db.getAllAsync<MessageRow>(
    `SELECT * FROM messages
     WHERE chat_key = ? AND created_at <= ?
     ORDER BY created_at DESC
     LIMIT ?`,
    chatKey,
    createdAt,
    padding
  )
  const newer = await db.getAllAsync<MessageRow>(
    `SELECT * FROM messages
     WHERE chat_key = ? AND created_at > ?
     ORDER BY created_at ASC
     LIMIT ?`,
    chatKey,
    createdAt,
    padding
  )
  const merged = new Map<string, MessageRow>()
  ;[...older, ...newer].forEach(row => merged.set(row.id, row))
  return Array.from(merged.values())
    .map(rowToMessage)
    .sort((a, b) => a.createdAt - b.createdAt)
}

export async function searchChatMessages(
  chatKey: string,
  filter: {
    keyword?: string
    sourceId?: number
    ctypes?: WSMessage['ctype'][]
    from?: number
    to?: number
    limit?: number
    oldestFirst?: boolean
  } = {}
): Promise<WSMessage[]> {
  const db = await getChatDatabase()
  const where = ['chat_key = ?']
  const args: (string | number)[] = [chatKey]
  if (filter.sourceId) {
    where.push('source = ?')
    args.push(filter.sourceId)
  }
  if (filter.ctypes?.length) {
    where.push(`ctype IN (${filter.ctypes.map(() => '?').join(',')})`)
    args.push(...filter.ctypes)
  }
  if (filter.from != null) {
    where.push('created_at >= ?')
    args.push(filter.from)
  }
  if (filter.to != null) {
    where.push('created_at < ?')
    args.push(filter.to)
  }
  const keyword = filter.keyword?.trim().replace(/[%_]/g, '')
  if (keyword) {
    where.push('payload LIKE ?')
    args.push(`%${keyword}%`)
  }
  const rows = await db.getAllAsync<MessageRow>(
    `SELECT * FROM messages
     WHERE ${where.join(' AND ')}
     ORDER BY created_at ${filter.oldestFirst ? 'ASC' : 'DESC'}
     LIMIT ?`,
    ...args,
    filter.limit ?? 300
  )
  return rows.map(rowToMessage)
}

export async function listChatMessageTimes(chatKey: string): Promise<number[]> {
  const db = await getChatDatabase()
  const rows = await db.getAllAsync<{ created_at: number }>(
    'SELECT created_at FROM messages WHERE chat_key = ?',
    chatKey
  )
  return rows.map(row => row.created_at)
}

export async function listMessages(
  chatKey: string,
  options: { limit?: number; before?: number } = {}
): Promise<WSMessage[]> {
  const db = await getChatDatabase()
  const limit = options.limit ?? 50
  const rows = options.before
    ? await db.getAllAsync<MessageRow>(
        `SELECT * FROM messages
         WHERE chat_key = ? AND created_at < ?
         ORDER BY created_at DESC
         LIMIT ?`,
        chatKey,
        options.before,
        limit
      )
    : await db.getAllAsync<MessageRow>(
        `SELECT * FROM messages
         WHERE chat_key = ?
         ORDER BY created_at DESC
         LIMIT ?`,
        chatKey,
        limit
      )
  return rows.reverse().map(rowToMessage)
}

export async function getMessage(id: string): Promise<WSMessage | null> {
  const db = await getChatDatabase()
  const row = await db.getFirstAsync<MessageRow>('SELECT * FROM messages WHERE id = ?', id)
  return row ? rowToMessage(row) : null
}

/** 本地最新一条消息 id，没有则返回 0，作为历史接口 fromId */
export async function getLatestMessageId(): Promise<string | 0> {
  const db = await getChatDatabase()
  const row = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM messages ORDER BY created_at DESC, rowid DESC LIMIT 1'
  )
  return row?.id || 0
}

export async function deleteConversationData(chatKey: string) {
  const db = await getChatDatabase()
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM messages WHERE chat_key = ?', chatKey)
    await db.runAsync('DELETE FROM conversations WHERE chat_key = ?', chatKey)
  })
}

/** 删掉和自己的私聊会话（peer 是当前用户，或 chat_key 为 member_自己_自己） */
export async function deleteSelfConversations(userId: number) {
  const db = await getChatDatabase()
  const selfKey = `member_${userId}_${userId}`
  const rows = await db.getAllAsync<{ chat_key: string }>(
    `SELECT chat_key FROM conversations WHERE dtype = 'member' AND (peer_id = ? OR chat_key = ?)`,
    userId,
    selfKey
  )
  for (const row of rows) {
    await deleteConversationData(row.chat_key)
  }
  return rows.map(row => row.chat_key)
}

export type PersistChatMessageInput = {
  message: WSMessage
  name?: string
  avatar?: string
  currentUserId?: number
  activeChatKey?: string | null
  /** 为 false 时只入库，不增加未读（历史回填用） */
  countUnread?: boolean
}

function peerIdFromMessage(message: WSMessage, currentUserId?: number) {
  if (message.dtype !== 'member') return message.destination
  if (currentUserId != null && message.source === currentUserId) return message.destination
  if (currentUserId != null && message.destination === currentUserId) return message.source
  return message.source
}

/** 消息入库，并更新会话预览 / 未读 */
export async function persistChatMessage(input: PersistChatMessageInput) {
  const message: WSMessage = {
    ...input.message,
    createdAt: normalizeCreatedAt(input.message.createdAt),
  }
  const chatKey = chatKeyFromMessage(message)
  if (!message.id) {
    return { chatKey, inserted: false, message }
  }

  const inserted = await insertMessage(message, chatKey)
  const isSelfChat =
    message.dtype === 'member' &&
    input.currentUserId != null &&
    Number(message.source) === Number(input.currentUserId) &&
    Number(message.destination) === Number(input.currentUserId)
  if (isSelfChat) {
    const db = await getChatDatabase()
    await db.runAsync('DELETE FROM conversations WHERE chat_key = ?', chatKey)
    return { chatKey, inserted, message }
  }

  const isMine = input.currentUserId != null && message.source === input.currentUserId
  const bumpUnread =
    (input.countUnread ?? true) && inserted && !isMine && input.activeChatKey !== chatKey

  await upsertConversation({
    chatKey,
    dtype: message.dtype,
    peerId: peerIdFromMessage(message, input.currentUserId),
    name: input.name,
    avatar: input.avatar,
    lastMessage: previewFromMessage(message),
    lastTime: message.createdAt,
  })
  if (bumpUnread) await bumpConversationUnread(chatKey)

  return { chatKey, inserted, message }
}
