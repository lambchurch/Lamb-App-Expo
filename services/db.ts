import * as SQLite from 'expo-sqlite'

import { CHAT_DB_NAME, chatDatabaseName } from './storage-config'

const SCHEMA_VERSION = 2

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
let switching = false

export function getChatDatabaseGeneration() {
  return generation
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
  if (version < SCHEMA_VERSION) {
    await instance.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`)
  }
}

export async function getChatDatabase(duringSwitch = false): Promise<SQLite.SQLiteDatabase> {
  if (switchTask && !duringSwitch) return switchTask
  if (db) return db
  if (opening) return opening

  const token = generation
  const name = dbName
  const task = (async () => {
    try {
      const instance = await SQLite.openDatabaseAsync(name)
      if (token !== generation || name !== dbName) {
        try {
          await instance.closeAsync()
        } catch {
          // 开库过程中已被 reset / switch
        }
        return getChatDatabase(duringSwitch)
      }
      await instance.execAsync('PRAGMA journal_mode = WAL;')
      await migrate(instance)
      if (token !== generation || name !== dbName) {
        try {
          await instance.closeAsync()
        } catch {
          // 迁移过程中已被 reset / switch
        }
        return getChatDatabase(duringSwitch)
      }
      db = instance
      return instance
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
  if (!switchTask && db && dbName === nextName) return Promise.resolve(db)
  if (switchTask) return switchTask.then(() => switchChatDatabase(userId))

  const task = (async () => {
    switching = true
    try {
      if (db && dbName === nextName) return db
      dbName = nextName
      await closeChatDatabase()
      return await getChatDatabase(true)
    } finally {
      switching = false
    }
  })()
  switchTask = task
  return task.finally(() => {
    if (switchTask === task) switchTask = null
  })
}

export async function closeChatDatabase() {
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

/** 登出时关掉并删除当前用户库，避免会话残留给下一个人 */
export async function resetChatDatabase() {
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
  try {
    await SQLite.deleteDatabaseAsync(name)
  } catch {
    // 文件不存在时忽略
  }
  dbName = CHAT_DB_NAME
}
