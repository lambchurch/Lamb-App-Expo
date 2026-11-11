import 'react-native-get-random-values'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

const KEY_PREFIX = 'chat_db_key_'

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export function userIdFromDatabaseName(name: string) {
  const match = /^lamb-chat-(.+)\.enc\.db$/.exec(name)
  return match?.[1] || null
}

/** 每个用户一把 32 字节密钥，只放在 Keychain / Keystore。Web 不加密。 */
export async function getChatDatabaseKeyHex(userId: string) {
  if (Platform.OS === 'web') return null
  const storeKey = `${KEY_PREFIX}${userId}`
  const existing = await SecureStore.getItemAsync(storeKey)
  if (existing && /^[0-9a-f]{64}$/i.test(existing)) return existing.toLowerCase()
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  const hex = bytesToHex(bytes)
  await SecureStore.setItemAsync(storeKey, hex)
  return hex
}

export async function deleteChatDatabaseKey(userId: string) {
  try {
    await SecureStore.deleteItemAsync(`${KEY_PREFIX}${userId}`)
  } catch {
    // 密钥不存在时忽略
  }
}
