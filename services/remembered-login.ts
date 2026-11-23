import * as SecureStore from 'expo-secure-store'

import { REMEMBERED_LOGIN_KEY } from './storage-config'

export type RememberedLogin = {
  mobile: string
  password: string
}

export async function getRememberedLogin(): Promise<RememberedLogin | null> {
  try {
    const raw = await SecureStore.getItemAsync(REMEMBERED_LOGIN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    const mobile = typeof parsed?.mobile === 'string' ? parsed.mobile : ''
    const password = typeof parsed?.password === 'string' ? parsed.password : ''
    if (!mobile || !password) return null
    return { mobile, password }
  } catch {
    return null
  }
}

export async function saveRememberedLogin(credentials: RememberedLogin): Promise<void> {
  await SecureStore.setItemAsync(REMEMBERED_LOGIN_KEY, JSON.stringify(credentials))
}

export async function clearRememberedLogin(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(REMEMBERED_LOGIN_KEY)
  } catch {
    // 删除失败不影响登录流程
  }
}
