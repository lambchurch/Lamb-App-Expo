import * as SecureStore from 'expo-secure-store'

import { ORG_AES_KEY_OWNER, ORG_AES_KEY_PREFIX } from './storage-config'

const AES_256_KEY_BYTES = 32

/**
 * 只进 Keychain / Keystore，不进 AsyncStorage、Redux 或日志。
 * THIS_DEVICE_ONLY：不随 iCloud / 设备备份迁走。
 */
const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}

type CachedKey = {
  userId: string
  key: string
}

let cache: CachedKey | null = null
let writesEnabled = false
let queue: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()
/** 组织信息明确没有 key 的用户，不再读回钥匙串里的旧密钥。 */
const plaintextUsers = new Set<string>()

function setCache(next: CachedKey | null) {
  const changed = cache?.userId !== next?.userId || cache?.key !== next?.key
  cache = next
  if (!changed) return
  listeners.forEach(listener => listener())
}

export function subscribeOrgAesKey(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function storeKey(userId: string) {
  const safe = String(userId).replace(/[^a-zA-Z0-9._-]/g, '')
  return `${ORG_AES_KEY_PREFIX}${safe}`
}

function isAes256Key(key: string) {
  return new TextEncoder().encode(key).length === AES_256_KEY_BYTES
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task)
  queue = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

async function deleteQuiet(key: string) {
  try {
    await SecureStore.deleteItemAsync(key, SECURE_OPTIONS)
  } catch {
    // 条目不存在时忽略
  }
}

/** 登录态下才允许把接口返回的密钥写入钥匙串。 */
export function allowOrgAesKeyWrites() {
  writesEnabled = true
}

/** 当前会话的组织 AES 密钥。只在内存里，登出后为空。 */
export function getOrgAesKey() {
  return cache?.key ?? null
}

export function loadOrgAesKey(userId: string) {
  return enqueue(async () => {
    if (!writesEnabled || plaintextUsers.has(userId)) return null
    if (cache?.userId === userId && cache.key) return cache.key
    try {
      const value = await SecureStore.getItemAsync(storeKey(userId), SECURE_OPTIONS)
      if (!writesEnabled || plaintextUsers.has(userId)) return null
      if (cache?.userId === userId && cache.key) return cache.key
      if (!value || !isAes256Key(value)) return null
      setCache({ userId, key: value })
      return value
    } catch {
      return cache?.userId === userId ? cache.key : null
    }
  })
}

/** 组织信息没有可用 key 时关掉加解密，并清掉这个用户已经存过的密钥。 */
export function disableOrgAesKey(userId: string) {
  plaintextUsers.add(userId)
  if (cache?.userId === userId) setCache(null)
  void enqueue(async () => {
    if (!plaintextUsers.has(userId)) return
    await deleteQuiet(storeKey(userId))
    if (plaintextUsers.has(userId) && cache?.userId === userId) setCache(null)
  })
}

export function persistOrgAesKey(userId: string, key: string) {
  if (!writesEnabled || !isAes256Key(key)) return
  plaintextUsers.delete(userId)
  setCache({ userId, key })
  void enqueue(async () => {
    if (!writesEnabled || cache?.userId !== userId || cache.key !== key) return
    try {
      await SecureStore.setItemAsync(storeKey(userId), key, SECURE_OPTIONS)
      if (!writesEnabled || cache?.userId !== userId || cache.key !== key) return
      await SecureStore.setItemAsync(ORG_AES_KEY_OWNER, userId, SECURE_OPTIONS)
    } catch {
      if (cache?.userId === userId && cache.key === key) setCache(null)
    }
  })
}

export function clearOrgAesKey() {
  writesEnabled = false
  plaintextUsers.clear()
  const memoryUserId = cache?.userId || ''
  setCache(null)
  return enqueue(async () => {
    let owner = memoryUserId
    try {
      owner = owner || (await SecureStore.getItemAsync(ORG_AES_KEY_OWNER, SECURE_OPTIONS)) || ''
    } catch {
      owner = memoryUserId
    }
    // 排队期间已经重新登录并写入新密钥时，只清掉上一个用户的条目
    if (writesEnabled && cache?.userId) {
      if (owner && owner !== cache.userId) await deleteQuiet(storeKey(owner))
      return
    }
    if (owner) await deleteQuiet(storeKey(owner))
    await deleteQuiet(ORG_AES_KEY_OWNER)
  })
}

/**
 * 取出第一个组织的 key 作为 aesKey 并写入钥匙串。
 * 返回给 Redux 的数据里不再带 key，避免密钥进缓存。
 */
export function takeOrgAesKey<T>(userId: unknown, response: T): T {
  if (!response || typeof response !== 'object') return response
  const data = (response as { data?: unknown }).data
  if (!Array.isArray(data)) return response
  const first = data[0] as { key?: unknown } | undefined
  const key = typeof first?.key === 'string' ? first.key.trim() : ''
  if (userId != null && userId !== '') {
    const id = String(userId)
    if (isAes256Key(key)) persistOrgAesKey(id, key)
    else disableOrgAesKey(id)
  }
  return {
    ...(response as object),
    data: data.map(item => {
      if (!item || typeof item !== 'object') return item
      const rest = { ...(item as Record<string, unknown>) }
      delete rest.key
      return rest
    }),
  } as T
}
