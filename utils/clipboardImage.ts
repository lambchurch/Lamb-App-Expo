import * as Clipboard from 'expo-clipboard'
import * as FileSystem from 'expo-file-system/legacy'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import type * as ImagePicker from 'expo-image-picker'
import { NativeModules, Platform } from 'react-native'

import { WSMessage } from '@/types/message'

const VIDEO_EXT = new Set(['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', '3gp', 'mpeg', 'mpg'])
const MAX_EDGE = 1600

function releaseQuietly(target: { release: () => void }) {
  try {
    target.release()
  } catch {
    // already released
  }
}

export type ClipboardDraftImage = {
  uri: string
  width: number
  height: number
  signature: string
}

const seenSignatures = new Set<string>()
const dirtyListeners = new Set<() => void>()
let needsRead = true
let pasteBlocked = false
let readSeq = 0
let currentOffer: ClipboardDraftImage | null = null

export function isCopyableChatImage(message: WSMessage) {
  const media = message.media
  if (message.ctype !== 'media' || !media) return false
  if (message.uploadStatus === 'uploading' || message.uploadStatus === 'failed') return false
  if (media.type === 'video') return false
  const ext = (media.mediaType || '').trim().toLowerCase().replace(/^\./, '')
  if (VIDEO_EXT.has(ext)) return false
  return Boolean(media.original || media.hd || media.thumbnail)
}

export function chatImageUrl(message: WSMessage) {
  const media = message.media
  return media?.original || media?.hd || media?.thumbnail || ''
}

export function markClipboardImageDirty() {
  needsRead = true
  pasteBlocked = false
  readSeq += 1
  currentOffer = null
  dirtyListeners.forEach(listener => listener())
}

export function subscribeClipboardImage(listener: () => void) {
  dirtyListeners.add(listener)
  return () => {
    dirtyListeners.delete(listener)
  }
}

export function rememberClipboardImage(signature: string) {
  seenSignatures.add(signature)
  if (currentOffer?.signature === signature) currentOffer = null
  needsRead = false
}

async function cacheDir() {
  if (!FileSystem.cacheDirectory) throw new Error('本地缓存不可用')
  const dir = `${FileSystem.cacheDirectory}clipboard-images/`
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined)
  return dir
}

async function materializeImage(url: string, headers?: Record<string, string>) {
  if (url.startsWith('file:')) return url
  const dir = await cacheDir()
  const dest = `${dir}src-${Date.now()}.img`
  if (url.startsWith('ph:') || url.startsWith('content:')) {
    await FileSystem.copyAsync({ from: url, to: dest })
    return dest
  }
  const result = await FileSystem.downloadAsync(url, dest, { headers: headers ?? {} })
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(dest, { idempotent: true })
    throw new Error(
      result.status === 401 || result.status === 403 ? '登录已过期，无法复制' : '图片下载失败'
    )
  }
  return result.uri
}

async function jpegBase64(uri: string) {
  try {
    const probe = ImageManipulator.manipulate(uri)
    let width = 0
    let height = 0
    try {
      const rendered = await probe.renderAsync()
      width = rendered.width || 0
      height = rendered.height || 0
      releaseQuietly(rendered)
    } finally {
      releaseQuietly(probe)
    }
    const context = ImageManipulator.manipulate(uri)
    try {
      const longest = Math.max(width, height)
      if (longest > MAX_EDGE) {
        if (width >= height) context.resize({ width: MAX_EDGE })
        else context.resize({ height: MAX_EDGE })
      }
      const image = await context.renderAsync()
      try {
        const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG })
        return await FileSystem.readAsStringAsync(saved.uri, {
          encoding: FileSystem.EncodingType.Base64,
        })
      } finally {
        releaseQuietly(image)
      }
    } finally {
      releaseQuietly(context)
    }
  } catch {
    return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 })
  }
}

export async function copyChatImageToClipboard(url: string, headers?: Record<string, string>) {
  const local = await materializeImage(url, headers)
  const base64 = await jpegBase64(local)
  await Clipboard.setImageAsync(base64)
  markClipboardImageDirty()
}

function imageSignature(image: Clipboard.ClipboardImage) {
  const raw = image.data || ''
  return `${image.size?.width || 0}x${image.size?.height || 0}:${raw.length}:${raw.slice(-32)}`
}

async function writeClipboardFile(dataUri: string) {
  const raw = dataUri.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '')
  const dir = await cacheDir()
  const dest = `${dir}paste-${Date.now()}.jpg`
  await FileSystem.writeAsStringAsync(dest, raw, { encoding: FileSystem.EncodingType.Base64 })
  return dest
}

export async function readClipboardImageOffer(): Promise<ClipboardDraftImage | null> {
  if (!needsRead || pasteBlocked) {
    return currentOffer && !seenSignatures.has(currentOffer.signature) ? currentOffer : null
  }
  const ticket = readSeq
  try {
    const hasImage = await Clipboard.hasImageAsync()
    if (ticket !== readSeq) return null
    if (!hasImage) {
      needsRead = false
      currentOffer = null
      return null
    }
    const image = await Clipboard.getImageAsync({ format: 'jpeg', jpegQuality: 0.85 })
    if (ticket !== readSeq) return null
    if (!image?.data) {
      pasteBlocked = true
      needsRead = false
      return null
    }
    const signature = imageSignature(image)
    if (seenSignatures.has(signature)) {
      needsRead = false
      currentOffer = null
      return null
    }
    needsRead = false
    const uri = await writeClipboardFile(image.data)
    currentOffer = {
      uri,
      width: image.size?.width || 0,
      height: image.size?.height || 0,
      signature,
    }
    return currentOffer
  } catch {
    return null
  }
}

export async function clipboardDraftFromPayload(
  payload?: {
    data?: string
    width?: number
    height?: number
  } | null
): Promise<ClipboardDraftImage | null> {
  if (!payload?.data) return null
  const uri = await writeClipboardFile(payload.data)
  const width = Number(payload.width) || 0
  const height = Number(payload.height) || 0
  return {
    uri,
    width,
    height,
    signature: `${width}x${height}:${payload.data.length}:${payload.data.slice(-32)}`,
  }
}

/** 用户点了粘贴时读取当前剪贴板，包含其他 App 和电脑同步过来的图片。 */
export async function readClipboardImageNow(): Promise<ClipboardDraftImage | null> {
  try {
    const native = NativeModules.ChatImagePasteMenu
    if (Platform.OS === 'ios' && native?.readImage) {
      const image = await native.readImage()
      if (!image?.data) return null
      const uri = await writeClipboardFile(image.data)
      const width = Number(image.width) || 0
      const height = Number(image.height) || 0
      return {
        uri,
        width,
        height,
        signature: `${width}x${height}:${String(image.data).length}:${String(image.data).slice(-32)}`,
      }
    }
    const hasImage = await Clipboard.hasImageAsync()
    if (!hasImage) return null
    const image = await Clipboard.getImageAsync({ format: 'jpeg', jpegQuality: 0.85 })
    if (!image?.data) return null
    const uri = await writeClipboardFile(image.data)
    return {
      uri,
      width: image.size?.width || 0,
      height: image.size?.height || 0,
      signature: imageSignature(image),
    }
  } catch {
    return null
  }
}

export function toPickedImage(image: ClipboardDraftImage): ImagePicker.ImagePickerAsset {
  return {
    uri: image.uri,
    width: image.width,
    height: image.height,
    mimeType: 'image/jpeg',
    fileName: `paste_${Date.now()}.jpg`,
    type: 'image',
  } as ImagePicker.ImagePickerAsset
}
