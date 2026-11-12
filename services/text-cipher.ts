import 'react-native-get-random-values'

import { gcm } from '@noble/ciphers/aes.js'
import { bytesToUtf8, randomBytes, utf8ToBytes } from '@noble/ciphers/utils.js'

import { getOrgAesKey, subscribeOrgAesKey } from './org-aes-key'

const IV_LENGTH = 12
const TAG_LENGTH = 16

function keyBytes() {
  const key = getOrgAesKey()
  if (!key) return null
  const bytes = utf8ToBytes(key)
  return bytes.length === 32 ? bytes : null
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToBytes(value: string) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** AES-256-GCM。密文是 Base64(12 字节 IV + 密文 + 16 字节标签)。 */
export function encryptText(plain: string) {
  const key = keyBytes()
  if (!key || !plain) return null
  try {
    const iv = randomBytes(IV_LENGTH)
    const encrypted = gcm(key, iv).encrypt(utf8ToBytes(plain))
    const payload = new Uint8Array(iv.length + encrypted.length)
    payload.set(iv, 0)
    payload.set(encrypted, iv.length)
    return bytesToBase64(payload)
  } catch {
    return null
  }
}

export function decryptText(payload?: string | null) {
  const key = keyBytes()
  const encoded = payload?.trim()
  if (!key || !encoded) return null
  try {
    const raw = base64ToBytes(encoded)
    if (raw.length <= IV_LENGTH + TAG_LENGTH) return null
    const plain = bytesToUtf8(gcm(key, raw.subarray(0, IV_LENGTH)).decrypt(raw.subarray(IV_LENGTH)))
    return plain || null
  } catch {
    return null
  }
}

/** 有组织密钥时展示解密后的 hash，否则直接展示 content。 */
export function textMessageBody(text?: { content?: string; hash?: string } | null) {
  if (!getOrgAesKey()) return text?.content ?? ''
  const hash = text?.hash?.trim()
  if (hash) {
    const plain = decryptText(hash)
    if (plain) return plain
  }
  return text?.content ?? ''
}

export function subscribeTextCipher(listener: () => void) {
  return subscribeOrgAesKey(listener)
}
