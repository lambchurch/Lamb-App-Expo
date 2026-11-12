import { getChatKey } from './chat-key'
import { getChatDatabase, runExclusive } from './db'

import { WSMessage, getMessagePreview, mergeWsMessage } from '@/types/message'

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
  last_text_signature: string
  last_text_signature_at: number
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
  /** 这个会话最后一条文字消息的 signature，非文字消息不覆盖 */
  lastTextSignature: string
  lastTextSignatureAt: number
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
    lastTextSignature: row.last_text_signature || '',
    lastTextSignatureAt: row.last_text_signature_at || 0,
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
  return getMessagePreview(message)
}

export function chatKeyFromMessage(message: WSMessage) {
  return getChatKey(message.dtype, message.destination, message.source)
}

async function listConversationsUnlocked(): Promise<Conversation[]> {
  const db = await getChatDatabase()
  const rows = await db.getAllAsync<ConversationRow>(
    'SELECT * FROM conversations ORDER BY pinned DESC, last_time DESC'
  )
  return rows.map(mapConversation)
}

async function getConversationUnlocked(chatKey: string): Promise<Conversation | null> {
  const db = await getChatDatabase()
  const row = await db.getFirstAsync<ConversationRow>(
    'SELECT * FROM conversations WHERE chat_key = ?',
    chatKey
  )
  return row ? mapConversation(row) : null
}

async function setConversationDraftUnlocked(input: {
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

async function upsertConversationUnlocked(input: UpsertConversationInput) {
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

async function setConversationPinnedUnlocked(chatKey: string, pinned: boolean) {
  const db = await getChatDatabase()
  await db.runAsync(
    'UPDATE conversations SET pinned = ?, updated_at = ? WHERE chat_key = ?',
    pinned ? 1 : 0,
    nowSec(),
    chatKey
  )
}

async function setConversationMutedUnlocked(chatKey: string, muted: boolean) {
  const db = await getChatDatabase()
  await db.runAsync(
    'UPDATE conversations SET muted = ?, updated_at = ? WHERE chat_key = ?',
    muted ? 1 : 0,
    nowSec(),
    chatKey
  )
}

async function setConversationUnreadUnlocked(chatKey: string, unread: number) {
  const db = await getChatDatabase()
  await db.runAsync(
    'UPDATE conversations SET unread = ?, updated_at = ? WHERE chat_key = ?',
    Math.max(0, unread),
    nowSec(),
    chatKey
  )
}

async function bumpConversationUnreadUnlocked(chatKey: string) {
  const db = await getChatDatabase()
  await db.runAsync(
    'UPDATE conversations SET unread = unread + 1, updated_at = ? WHERE chat_key = ?',
    nowSec(),
    chatKey
  )
}

async function insertMessageUnlocked(message: WSMessage, chatKey = chatKeyFromMessage(message)) {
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
  if (result.changes > 0) return true
  await mergeStoredMessageText(message)
  return false
}

/** 本地已经有这条消息时，把服务端补下的 signature / hash 写回去。 */
async function mergeStoredMessageText(message: WSMessage) {
  if (!message.id || !message.text) return
  const db = await getChatDatabase()
  const current = await db.getFirstAsync<MessageRow>(
    'SELECT * FROM messages WHERE id = ?',
    message.id
  )
  if (!current) return
  const existing = rowToMessage(current)
  const merged = mergeWsMessage(existing, message)
  if (merged === existing) return
  await db.runAsync(
    'UPDATE messages SET payload = ? WHERE id = ?',
    serializePayload(merged),
    message.id
  )
}

async function updateMessageRecordUnlocked(id: string, patch: Partial<WSMessage>) {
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

async function listMessagesAroundUnlocked(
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

async function searchChatMessagesUnlocked(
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

async function listChatMessageTimesUnlocked(chatKey: string): Promise<number[]> {
  const db = await getChatDatabase()
  const rows = await db.getAllAsync<{ created_at: number }>(
    'SELECT created_at FROM messages WHERE chat_key = ?',
    chatKey
  )
  return rows.map(row => row.created_at)
}

async function listMessagesUnlocked(
  chatKey: string,
  options: { before?: number } = {}
): Promise<WSMessage[]> {
  const db = await getChatDatabase()
  const rows = options.before
    ? await db.getAllAsync<MessageRow>(
        `SELECT * FROM messages
         WHERE chat_key = ? AND created_at < ?
         ORDER BY created_at ASC`,
        chatKey,
        options.before
      )
    : await db.getAllAsync<MessageRow>(
        `SELECT * FROM messages
         WHERE chat_key = ?
         ORDER BY created_at ASC`,
        chatKey
      )
  return rows.map(rowToMessage)
}

async function getMessageUnlocked(id: string): Promise<WSMessage | null> {
  const db = await getChatDatabase()
  const row = await db.getFirstAsync<MessageRow>('SELECT * FROM messages WHERE id = ?', id)
  return row ? rowToMessage(row) : null
}

const HISTORY_CURSOR_KEY = 'history_from_id'
const HISTORY_CURSOR_AT_KEY = 'history_from_at'

export function messageIdRank(id?: string | number | null) {
  const text = String(id ?? '').trim()
  if (!/^\d+$/.test(text)) return null
  try {
    return BigInt(text)
  } catch {
    return null
  }
}

function newerMessageId(current: string | 0, next: string | 0): string | 0 {
  const left = messageIdRank(current)
  const right = messageIdRank(next)
  if (left != null && right != null) return left >= right ? String(current) : String(next)
  if (left != null) return String(current)
  if (right != null) return String(next)
  if (current && current !== 0) return current
  if (next && next !== 0) return next
  return 0
}

async function readMeta(key: string) {
  try {
    const db = await getChatDatabase()
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_meta WHERE key = ?',
      key
    )
    return row?.value || ''
  } catch {
    return ''
  }
}

async function readHistoryCursor() {
  const id = await readMeta(HISTORY_CURSOR_KEY)
  const createdAt = Number(await readMeta(HISTORY_CURSOR_AT_KEY)) || 0
  return { id, createdAt }
}

async function latestMessagePoint(chatKey?: string) {
  const db = await getChatDatabase()
  const row = chatKey
    ? await db.getFirstAsync<{ id: string; created_at: number }>(
        `SELECT id, created_at FROM messages
         WHERE chat_key = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT 1`,
        chatKey
      )
    : await db.getFirstAsync<{ id: string; created_at: number }>(
        `SELECT id, created_at FROM messages
         ORDER BY created_at DESC, rowid DESC
         LIMIT 1`
      )
  if (!row?.id) return { id: '', createdAt: 0 }
  return { id: row.id, createdAt: normalizeCreatedAt(row.created_at) }
}

function laterPoint(
  current: { id: string; createdAt: number },
  next: { id: string; createdAt: number }
) {
  if (!next.id) return current
  if (!current.id) return next
  return next.createdAt >= current.createdAt ? next : current
}

/** 历史接口的 fromId。清空后仍用清空前见过的最新消息，避免 fromId 退回 0。 */
async function getLatestMessageIdUnlocked(): Promise<string | 0> {
  const row = await latestMessagePoint()
  const cursor = await readHistoryCursor()
  if (!row.id && !cursor.id) return 0
  if (!row.id) return cursor.id
  if (!cursor.id) return row.id
  if (cursor.createdAt > 0) return row.createdAt > cursor.createdAt ? row.id : cursor.id
  return newerMessageId(row.id, cursor.id) || row.id
}

/** 这条消息不晚于该会话清空时的最后一条，就不再入库、不再显示。 */
async function isClearedMessageUnlocked(chatKey: string, messageId?: string, createdAt?: number) {
  if (!chatKey) return false
  const db = await getChatDatabase()
  const row = await db.getFirstAsync<{ cleared_message_id: string; cleared_message_at: number }>(
    'SELECT cleared_message_id, cleared_message_at FROM conversations WHERE chat_key = ?',
    chatKey
  )
  if (!row) return false
  if (messageId && row.cleared_message_id && String(messageId) === String(row.cleared_message_id)) {
    return true
  }
  const limit = Number(row.cleared_message_at) || 0
  const at = createdAt ? normalizeCreatedAt(createdAt) : 0
  if (limit > 0 && at <= limit) return true
  const rank = messageIdRank(messageId)
  const cleared = messageIdRank(row.cleared_message_id)
  return cleared != null && rank != null && rank <= cleared
}

/** 删掉这个会话的本地消息，并记住清空位置，避免历史接口把它们拉回来。 */
async function clearChatMessagesUnlocked(chatKey: string) {
  if (!chatKey) return { id: '', createdAt: 0 }
  const db = await getChatDatabase()
  const cursor = laterPoint(await readHistoryCursor(), await latestMessagePoint())
  const previous = await db.getFirstAsync<{
    cleared_message_id: string
    cleared_message_at: number
  }>('SELECT cleared_message_id, cleared_message_at FROM conversations WHERE chat_key = ?', chatKey)
  const boundary = laterPoint(
    {
      id: previous?.cleared_message_id || '',
      createdAt: Number(previous?.cleared_message_at) || 0,
    },
    await latestMessagePoint(chatKey)
  )
  await db.withTransactionAsync(async () => {
    if (cursor.id) {
      await db.runAsync(
        `INSERT INTO app_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        HISTORY_CURSOR_KEY,
        cursor.id
      )
      await db.runAsync(
        `INSERT INTO app_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        HISTORY_CURSOR_AT_KEY,
        String(cursor.createdAt || 0)
      )
    }
    await db.runAsync('DELETE FROM messages WHERE chat_key = ?', chatKey)
    await db.runAsync(
      `UPDATE conversations
       SET last_message = '', unread = 0, cleared_message_id = ?, cleared_message_at = ?, updated_at = ?
       WHERE chat_key = ?`,
      boundary.id,
      boundary.createdAt || 0,
      nowSec(),
      chatKey
    )
  })
  return boundary
}

async function deleteConversationDataUnlocked(chatKey: string) {
  const db = await getChatDatabase()
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM messages WHERE chat_key = ?', chatKey)
    await db.runAsync('DELETE FROM conversations WHERE chat_key = ?', chatKey)
  })
}

/** 删掉和自己的私聊会话（peer 是当前用户，或 chat_key 为 member_自己_自己） */
async function deleteSelfConversationsUnlocked(userId: number) {
  const db = await getChatDatabase()
  const selfKey = `member_${userId}_${userId}`
  const rows = await db.getAllAsync<{ chat_key: string }>(
    `SELECT chat_key FROM conversations WHERE dtype = 'member' AND (peer_id = ? OR chat_key = ?)`,
    userId,
    selfKey
  )
  for (const row of rows) {
    await deleteConversationDataUnlocked(row.chat_key)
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
async function persistChatMessageUnlocked(input: PersistChatMessageInput) {
  const message: WSMessage = {
    ...input.message,
    createdAt: normalizeCreatedAt(input.message.createdAt),
  }
  const chatKey = chatKeyFromMessage(message)
  if (!message.id) {
    return { chatKey, inserted: false, message, skipped: false }
  }
  if (await isClearedMessageUnlocked(chatKey, message.id, message.createdAt)) {
    return { chatKey, inserted: false, message, skipped: true }
  }

  const inserted = await insertMessageUnlocked(message, chatKey)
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

  await upsertConversationUnlocked({
    chatKey,
    dtype: message.dtype,
    peerId: peerIdFromMessage(message, input.currentUserId),
    name: input.name,
    avatar: input.avatar,
    lastMessage: previewFromMessage(message),
    lastTime: message.createdAt,
  })
  if (bumpUnread) await bumpConversationUnreadUnlocked(chatKey)
  const signature = message.ctype === 'text' ? message.text?.signature?.trim() : ''
  if (signature) await rememberLastTextSignatureUnlocked(chatKey, signature, message.createdAt)

  return { chatKey, inserted, message }
}

/** 只在这条文字不早于已记下的文字时更新，图片和文件不会把 signature 清掉。 */
async function rememberLastTextSignatureUnlocked(
  chatKey: string,
  signature: string,
  createdAt: number
) {
  const value = signature.trim()
  if (!chatKey || !value) return
  const at = normalizeCreatedAt(createdAt)
  const db = await getChatDatabase()
  await db.runAsync(
    `UPDATE conversations
     SET last_text_signature = ?, last_text_signature_at = ?
     WHERE chat_key = ? AND last_text_signature_at <= ?`,
    value,
    at,
    chatKey,
    at
  )
}

/** 密钥就绪后，把各会话最后一条文本预览改成解密后的原文。 */
async function refreshConversationTextPreviewsUnlocked() {
  const db = await getChatDatabase()
  const rows = await db.getAllAsync<MessageRow>(
    `SELECT m.* FROM messages m
     INNER JOIN (
       SELECT chat_key, MAX(rowid) AS rowid
       FROM messages
       WHERE (chat_key, created_at) IN (
         SELECT chat_key, MAX(created_at) FROM messages GROUP BY chat_key
       )
       GROUP BY chat_key
     ) latest ON m.rowid = latest.rowid`
  )
  let changed = false
  for (const row of rows) {
    if (row.ctype !== 'text') continue
    const preview = getMessagePreview(rowToMessage(row))
    const result = await db.runAsync(
      'UPDATE conversations SET last_message = ? WHERE chat_key = ? AND last_message != ?',
      preview,
      row.chat_key,
      preview
    )
    if (result.changes > 0) changed = true
  }
  return changed
}

function queued<T extends (...args: never[]) => Promise<unknown>>(fn: T): T {
  return ((...args: Parameters<T>) => runExclusive(() => fn(...args))) as T
}

export const listConversations = queued(listConversationsUnlocked)
export const getConversation = queued(getConversationUnlocked)
export const setConversationDraft = queued(setConversationDraftUnlocked)
export const upsertConversation = queued(upsertConversationUnlocked)
export const setConversationPinned = queued(setConversationPinnedUnlocked)
export const setConversationMuted = queued(setConversationMutedUnlocked)
export const setConversationUnread = queued(setConversationUnreadUnlocked)
export const bumpConversationUnread = queued(bumpConversationUnreadUnlocked)
export const insertMessage = queued(insertMessageUnlocked)
export const updateMessageRecord = queued(updateMessageRecordUnlocked)
export const listMessagesAround = queued(listMessagesAroundUnlocked)
export const searchChatMessages = queued(searchChatMessagesUnlocked)
export const listChatMessageTimes = queued(listChatMessageTimesUnlocked)
export const listMessages = queued(listMessagesUnlocked)
export const getMessage = queued(getMessageUnlocked)
export const getLatestMessageId = queued(getLatestMessageIdUnlocked)
export const isClearedMessage = queued(isClearedMessageUnlocked)
export const clearChatMessages = queued(clearChatMessagesUnlocked)
export const deleteConversationData = queued(deleteConversationDataUnlocked)
export const deleteSelfConversations = queued(deleteSelfConversationsUnlocked)
export const persistChatMessage = queued(persistChatMessageUnlocked)
export const rememberLastTextSignature = queued(rememberLastTextSignatureUnlocked)
export const refreshConversationTextPreviews = queued(refreshConversationTextPreviewsUnlocked)
