import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio'
import * as FileSystem from 'expo-file-system/legacy'
import Toast from 'react-native-toast-message'

type Snapshot = {
  id: string | null
  playing: boolean
  progress: number
}

type Listener = (snapshot: Snapshot) => void

const KNOWN_EXTS = ['wav', 'caf', 'm4a', 'mp3', 'aac', 'mp4']

let player: AudioPlayer | null = null
let currentId: string | null = null
let currentUrl: string | null = null
let playing = false
let progress = 0
let switching = false
const listeners = new Set<Listener>()

function snapshot(): Snapshot {
  return { id: currentId, playing, progress }
}

function emit() {
  const next = snapshot()
  listeners.forEach(listener => listener(next))
}

function resetToStart() {
  playing = false
  progress = 0
  try {
    if (!player) return
    player.pause()
    void player.seekTo(0)
  } catch {
    // player already released
  }
}

function attach(next: AudioPlayer) {
  next.loop = false
  next.muted = false
  next.volume = 1
  next.addListener('playbackStatusUpdate', (status: AudioStatus) => {
    if (status.error) {
      playing = false
      progress = 0
      emit()
      Toast.show({ type: 'error', text2: '语音播放失败' })
      return
    }
    if (status.didJustFinish) {
      if (switching) return
      resetToStart()
      emit()
      return
    }
    if (!playing || switching) return
    const duration = status.duration
    if (!Number.isFinite(duration) || duration <= 0) return
    progress = Math.min(1, Math.max(0, status.currentTime / duration))
    emit()
  })
}

function isLocalUri(url: string) {
  return url.startsWith('file:') || url.startsWith('content:')
}

function urlExt(url: string) {
  const match = url.split('?')[0].match(/\.([a-z0-9]+)$/i)
  const ext = match?.[1]?.toLowerCase()
  if (ext && KNOWN_EXTS.includes(ext)) return ext
  return null
}

function headerText(base64: string) {
  try {
    return globalThis.atob(base64).slice(0, 16)
  } catch {
    return ''
  }
}

function sniffedExt(header: string) {
  if (header.startsWith('{') || header.startsWith('[')) return 'json'
  if (header.startsWith('RIFF') && header.includes('WAVE')) return 'wav'
  if (header.slice(4, 8) === 'ftyp') return 'm4a'
  if (header.startsWith('caff')) return 'caf'
  if (header.startsWith('ID3')) return 'mp3'
  return null
}

async function readHeader(uri: string) {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
    length: 16,
  }).catch(() => '')
  return headerText(base64)
}

async function withPlayableExtension(uri: string, fallback: string | null) {
  const header = await readHeader(uri)
  const sniffed = sniffedExt(header)
  if (sniffed === 'json') throw new Error('voice payload is not audio')
  const ext = sniffed || fallback || 'wav'
  if (uri.toLowerCase().endsWith(`.${ext}`)) return uri
  const dest = uri.replace(/(\.[a-z0-9]+)?$/i, `.${ext}`)
  if (dest === uri) return uri
  await FileSystem.moveAsync({ from: uri, to: dest }).catch(async () => {
    await FileSystem.copyAsync({ from: uri, to: dest })
    await FileSystem.deleteAsync(uri, { idempotent: true })
  })
  return dest
}

async function resolvePlayable(url: string, headers?: Record<string, string>) {
  if (isLocalUri(url)) return withPlayableExtension(url, urlExt(url))
  if (!FileSystem.cacheDirectory) return url

  const dir = `${FileSystem.cacheDirectory}chat-voices/`
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined)
  const id = url.split('/').filter(Boolean).pop()?.split('?')[0] || 'voice'
  const safeId = id.replace(/[^\w.-]/g, '_')
  const guessed = urlExt(url)

  for (const ext of KNOWN_EXTS) {
    const candidate = `${dir}${safeId}.${ext}`
    const existing = await FileSystem.getInfoAsync(candidate)
    if (existing.exists && !existing.isDirectory && (existing.size ?? 0) > 44) {
      return candidate
    }
  }

  const legacy = `${dir}${safeId}.${guessed || 'wav'}`
  const legacyInfo = await FileSystem.getInfoAsync(legacy)
  if (legacyInfo.exists && !legacyInfo.isDirectory && (legacyInfo.size ?? 0) > 44) {
    return withPlayableExtension(legacyInfo.uri || legacy, guessed)
  }

  const part = `${dir}${safeId}.part`
  const result = await FileSystem.downloadAsync(url, part, { headers: headers ?? {} })
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(part, { idempotent: true })
    throw new Error(`voice download ${result.status}`)
  }
  return withPlayableExtension(result.uri, guessed)
}

async function ensureSource(url: string) {
  if (!player) {
    player = createAudioPlayer(url, { updateInterval: 100 })
    currentUrl = url
    attach(player)
    return
  }
  if (currentUrl === url) return
  player.replace(url)
  currentUrl = url
}

export function subscribeVoicePlayback(listener: Listener) {
  listeners.add(listener)
  listener(snapshot())
  return () => {
    listeners.delete(listener)
  }
}

export async function toggleVoicePlayback(
  id: string,
  url: string,
  headers?: Record<string, string>
) {
  if (!url) {
    Toast.show({ type: 'info', text2: '语音还没准备好' })
    return
  }
  if (switching) return

  if (currentId === id && playing && player) {
    playing = false
    try {
      player.pause()
    } catch {
      // ignore
    }
    emit()
    return
  }

  playing = true
  currentId = id
  emit()
  switching = true
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: false,
      interruptionMode: 'doNotMix',
    })
    const playable = await resolvePlayable(url, headers)
    const sameClip = currentId === id && currentUrl === playable && player != null
    const atEnd =
      !!player &&
      sameClip &&
      Number.isFinite(player.duration) &&
      player.duration > 0 &&
      player.currentTime >= player.duration - 0.25
    await ensureSource(playable)
    if (!player) return
    currentId = id
    if (!sameClip || atEnd) {
      await player.seekTo(0)
      progress = 0
    }
    playing = true
    player.play()
    emit()
  } catch {
    playing = false
    progress = 0
    emit()
    Toast.show({ type: 'error', text2: '语音播放失败' })
  } finally {
    switching = false
  }
}
