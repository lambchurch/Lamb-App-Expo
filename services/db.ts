import { File } from 'expo-file-system'
import * as SQLite from 'expo-sqlite'
import { Platform } from 'react-native'

import { deleteChatDatabaseKey, getChatDatabaseKeyHex, userIdFromDatabaseName } from './chat-db-key'
import { CHAT_DB_NAME, chatDatabaseName, legacyChatDatabaseName } from './storage-config'

const SCHEMA_VERSION = 5

const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS conversations (
  chat_key TEXT PRIMARY KEY NOT NULL,
  dtype TEXT NOT NULL,
  peer_id INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT '',
  last_message TEXT NOT NULL DEFAULT '',
  last_time INTEGER NOT NULL DEFAULT 0,
  unread INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  muted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY NOT NULL,
  chat_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  source INTEGER NOT NULL,
  dtype TEXT NOT NULL,
  destination INTEGER NOT NULL,
  ctype TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  upload_status TEXT,
  upload_progress INTEGER
);

CREATE INDEX IF NOT EXISTS idx_messages_chat_created
  ON messages (chat_key, created_at);
`

let db: SQLite.SQLiteDatabase | null = null
let dbName = CHAT_DB_NAME
let opening: Promise<SQLite.SQLiteDatabase> | null = null
let generation = 0
let switchTask: Promise<SQLite.SQLiteDatabase> | null = null
let exclusiveTail: Promise<void> = Promise.resolve()
let exclusiveDepth = 0

/**
 * 串行执行数据库操作。expo-sqlite 的队列是并发的，关库和 finalize 叠在一起会直接 SIGSEGV。
 * 这里不支持重入：已经占着锁的函数只能调用不排队的内部实现。
 */
export function runExclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = exclusiveTail.then(async () => {
    exclusiveDepth += 1
    try {
      return await task()
    } finally {
      exclusiveDepth -= 1
    }
  })
  exclusiveTail = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

export function getChatDatabaseGeneration() {
  return generation
}

type LegacyConversation = {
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
  draft?: string
}

type LegacyMessage = {
  id: string
  chat_key: string
  created_at: number
  source: number
  dtype: string
  destination: number
  ctype: string
  payload: string
  upload_status: string | null
  upload_progress: number | null
}

/** 安卓的 defaultDatabaseDirectory 是普通绝对路径，expo-file-system 只认 file:// */
function databaseDirectoryUri() {
  const directory = SQLite.defaultDatabaseDirectory
  if (!directory) return null
  if (/^[a-z][a-z0-9+.-]*:/i.test(directory)) return directory
  return `file://${directory}`
}

function databaseFile(name: string) {
  const directory = databaseDirectoryUri()
  if (!directory) return null
  return new File(directory, name)
}

function fileExists(file: File | null) {
  if (!file) return false
  try {
    return file.exists
  } catch {
    return false
  }
}

function deleteDatabaseFiles(name: string) {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      const file = databaseFile(`${name}${suffix}`)
      if (fileExists(file)) file?.delete()
    } catch {
      // 文件不存在或仍被占用时忽略
    }
  }
}

/** 把旧明文库里的会话和消息搬进加密库，然后删掉明文文件 */
async function importLegacyConversations(encrypted: SQLite.SQLiteDatabase, userId: string) {
  if (Platform.OS === 'web') return
  const legacyName = legacyChatDatabaseName(userId)
  if (!fileExists(databaseFile(legacyName))) return

  let legacy: SQLite.SQLiteDatabase | null = null
  try {
    legacy = await SQLite.openDatabaseAsync(legacyName)
    const conversations = await legacy.getAllAsync<LegacyConversation>(
      'SELECT * FROM conversations'
    )
    const messages = await legacy.getAllAsync<LegacyMessage>('SELECT * FROM messages')
    await legacy.closeAsync()
    legacy = null

    await encrypted.execAsync('BEGIN')
    try {
      for (const row of conversations) {
        await encrypted.runAsync(
          `INSERT OR IGNORE INTO conversations (
            chat_key, dtype, peer_id, name, avatar, last_message, last_time, unread, pinned, muted, updated_at, draft
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          row.chat_key,
          row.dtype,
          row.peer_id,
          row.name || '',
          row.avatar || '',
          row.last_message || '',
          row.last_time || 0,
          row.unread || 0,
          row.pinned || 0,
          row.muted || 0,
          row.updated_at || 0,
          row.draft || ''
        )
      }
      for (const row of messages) {
        await encrypted.runAsync(
          `INSERT OR IGNORE INTO messages (
            id, chat_key, created_at, source, dtype, destination, ctype, payload, upload_status, upload_progress
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          row.id,
          row.chat_key,
          row.created_at || 0,
          row.source,
          row.dtype,
          row.destination,
          row.ctype,
          row.payload || '{}',
          row.upload_status,
          row.upload_progress
        )
      }
      await encrypted.execAsync('COMMIT')
    } catch (err) {
      try {
        await encrypted.execAsync('ROLLBACK')
      } catch {
        // 事务已结束则忽略
      }
      throw err
    }
  } catch {
    // 旧库打不开就留着，避免误删
    return
  } finally {
    try {
      await legacy?.closeAsync()
    } catch {
      // 已关闭则忽略
    }
  }
  deleteDatabaseFiles(legacyName)
}

async function migrate(instance: SQLite.SQLiteDatabase) {
  const row = await instance.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
  const version = row?.user_version ?? 0
  if (version < 1) {
    await instance.execAsync(SCHEMA_V1)
  }
  if (version < 2) {
    await instance.execAsync(`ALTER TABLE conversations ADD COLUMN draft TEXT NOT NULL DEFAULT ''`)
  }
  if (version < 3) {
    await instance.execAsync(
      `ALTER TABLE conversations ADD COLUMN last_text_signature TEXT NOT NULL DEFAULT ''`
    )
    await instance.execAsync(
      `ALTER TABLE conversations ADD COLUMN last_text_signature_at INTEGER NOT NULL DEFAULT 0`
    )
  }
  if (version < 4) {
    await instance.execAsync(
      `CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      )`
    )
    await instance.execAsync(
      `ALTER TABLE conversations ADD COLUMN cleared_message_id TEXT NOT NULL DEFAULT ''`
    )
  }
  if (version < 5) {
    await instance.execAsync(
      `ALTER TABLE conversations ADD COLUMN cleared_message_at INTEGER NOT NULL DEFAULT 0`
    )
  }
  if (version < SCHEMA_VERSION) {
    await instance.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`)
  }
}

export async function getChatDatabase(duringSwitch = false): Promise<SQLite.SQLiteDatabase> {
  // 锁里的查询如果再等 switchTask，而 switch 正排在这把锁后面，就会死锁
  if (switchTask && !duringSwitch && exclusiveDepth === 0) return switchTask
  if (db) return db
  if (opening) return opening

  const token = generation
  const name = dbName
  const task = (async () => {
    await Promise.resolve()
    let instance: SQLite.SQLiteDatabase | null = null
    try {
      const userId = userIdFromDatabaseName(name)
      const keyHex = userId ? await getChatDatabaseKeyHex(userId) : null
      if (token !== generation || name !== dbName) {
        if (opening === task) opening = null
        return getChatDatabase(duringSwitch)
      }
      instance = await SQLite.openDatabaseAsync(name)
      if (token !== generation || name !== dbName) {
        await instance.closeAsync()
        if (opening === task) opening = null
        return getChatDatabase(duringSwitch)
      }
      if (keyHex) {
        await instance.execAsync(`PRAGMA key = "x'${keyHex}'"`)
      }
      await instance.execAsync('PRAGMA journal_mode = WAL;')
      await migrate(instance)
      if (token !== generation || name !== dbName) {
        await instance.closeAsync()
        if (opening === task) opening = null
        return getChatDatabase(duringSwitch)
      }
      if (userId && keyHex) {
        try {
          await importLegacyConversations(instance, userId)
        } catch {
          // 旧库迁不走也先打开加密库，历史接口还能补消息
        }
      }
      db = instance
      return instance
    } catch (err) {
      try {
        await instance?.closeAsync()
      } catch {
        // 开库失败时把连接关掉
      }
      throw err
    } finally {
      if (opening === task) opening = null
    }
  })()
  opening = task
  return task
}

/** 登录后按用户切换库；未传 userId 时用默认 `lamb-chat.db` */
export function switchChatDatabase(userId?: number | string | null) {
  const nextName = chatDatabaseName(userId)
  if (switchTask) return switchTask.then(() => switchChatDatabase(userId))

  const task = runExclusive(async () => {
    if (db && dbName === nextName) return db
    dbName = nextName
    await closeChatDatabaseUnlocked()
    return await getChatDatabase(true)
  })
  switchTask = task
  return task.finally(() => {
    if (switchTask === task) switchTask = null
  })
}

async function closeChatDatabaseUnlocked() {
  generation += 1
  const instance = db
  db = null
  opening = null
  if (!instance) return
  try {
    await instance.closeAsync()
  } catch {
    // 已关闭则忽略
  }
}

export function closeChatDatabase() {
  return runExclusive(closeChatDatabaseUnlocked)
}

/** 登出时关掉并删除当前用户库，避免会话残留给下一个人 */
export function resetChatDatabase() {
  return runExclusive(resetChatDatabaseUnlocked)
}

async function resetChatDatabaseUnlocked() {
  const name = dbName
  const instance = db
  generation += 1
  db = null
  opening = null
  if (instance) {
    try {
      await instance.execAsync(`
        DROP TABLE IF EXISTS messages;
        DROP TABLE IF EXISTS conversations;
        PRAGMA user_version = 0;
      `)
    } catch {
      // 删表失败仍继续关库删文件
    }
    try {
      await instance.closeAsync()
    } catch {
      // 已关闭则忽略
    }
  }
  deleteDatabaseFiles(name)
  const userId = userIdFromDatabaseName(name)
  if (userId) {
    deleteDatabaseFiles(legacyChatDatabaseName(userId))
    let removed = false
    try {
      removed = databaseFile(name)?.exists === false
    } catch {
      removed = false
    }
    if (removed) await deleteChatDatabaseKey(userId)
  }
  dbName = CHAT_DB_NAME
}
