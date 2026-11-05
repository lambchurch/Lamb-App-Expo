import {
  DeviceEventEmitter,
  Linking,
  NativeEventEmitter,
  NativeModules,
  Platform,
} from 'react-native'

export type SharedFile = {
  uri: string
  name: string
  mime: string
  size: number
}

let current: SharedFile[] = []
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach(listener => listener())
}

export function getIncomingShare() {
  return current
}

export function setIncomingShare(files: SharedFile[]) {
  current = files
  notify()
}

export function clearIncomingShare() {
  if (!current.length) return
  current = []
  notify()
}

export function subscribeIncomingShare(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function normalize(raw: unknown): SharedFile[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map(item => {
      const file = item as Record<string, unknown>
      let uri = String(file.uri || file.path || '')
      if (uri && !uri.includes('://')) uri = `file://${uri}`
      return {
        uri,
        name: String(file.name || '文件'),
        mime: String(file.mime || file.mimeType || 'application/octet-stream'),
        size: Number(file.size) || 0,
      }
    })
    .filter(file => file.uri)
}

export async function pullIncomingShare() {
  const native = NativeModules.IncomingShare
  if (!native?.consume) return current
  try {
    const raw = await native.consume()
    const files = normalize(raw)
    if (files.length) setIncomingShare(files)
  } catch {
    // 旧包没有这个原生模块时，分享入口不可用。
  }
  return current
}

export function subscribeNativeShare(onShare: () => void) {
  const native = NativeModules.IncomingShare
  const subs = [
    Linking.addEventListener('url', ({ url }) => {
      if (url.includes('shareToChat')) onShare()
    }),
  ]
  if (native) {
    if (Platform.OS === 'ios') {
      subs.push(new NativeEventEmitter(native).addListener('incomingShare', onShare))
    } else {
      subs.push(DeviceEventEmitter.addListener('incomingShare', onShare))
    }
  }
  Linking.getInitialURL()
    .then(url => {
      if (url?.includes('shareToChat')) onShare()
    })
    .catch(() => {})
  return () => subs.forEach(sub => sub.remove())
}
