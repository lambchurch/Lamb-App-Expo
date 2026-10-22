import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'

import { AUTH_TOKEN_KEY } from './storage-config'

const PERSIST_ROOT_KEY = 'persist:root'

function unwrapPersistedValue(value: unknown): string {
  if (value == null) return ''
  if (typeof value !== 'string') return String(value)
  try {
    const parsed = JSON.parse(value)
    return typeof parsed === 'string' ? parsed : value
  } catch {
    return value
  }
}

export async function getToken(): Promise<string> {
  try {
    return (await SecureStore.getItemAsync(AUTH_TOKEN_KEY)) || ''
  } catch {
    return ''
  }
}

export async function setToken(token: string): Promise<void> {
  if (!token) {
    await clearToken()
    return
  }
  await SecureStore.setItemAsync(AUTH_TOKEN_KEY, token)
}

export async function clearToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY)
  } catch {
    // Keychain 删除失败时仍继续清 Redux，避免卡在已登录态
  }
}

/** 旧版 redux-persist 里的 token 迁到 SecureStore，只跑一次 */
export async function migratePersistedToken(): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(PERSIST_ROOT_KEY)
    if (!raw) return ''
    const parsed = JSON.parse(raw)
    const token = unwrapPersistedValue(parsed?.token)
    if (!token) return ''

    await setToken(token)
    delete parsed.token
    await AsyncStorage.setItem(PERSIST_ROOT_KEY, JSON.stringify(parsed))
    return token
  } catch {
    return ''
  }
}
