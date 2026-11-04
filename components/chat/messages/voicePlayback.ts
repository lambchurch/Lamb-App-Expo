import * as FileSystem from 'expo-file-system/legacy'
import { createVideoPlayer, type VideoPlayer } from 'expo-video'
import Toast from 'react-native-toast-message'

type Snapshot = {
  id: string | null
  playing: boolean
  progress: number
}

type Listener = (snapshot: Snapshot) => void

let player: VideoPlayer | null = null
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
    player.currentTime = 0
  } catch {
    // player already released
  }
}

function attach(next: VideoPlayer) {
  next.loop = false
  next.muted = false
  next.volume = 1
  next.audioMixingMode = 'doNotMix'
  next.timeUpdateEventInterval = 0.1
  next.addListener('timeUpdate', ({ currentTime }) => {
    const duration = next.duration
    if (!playing || switching || !Number.isFinite(duration) || duration <= 0) return
    progress = Math.min(1, Math.max(0, currentTime / duration))
    emit()
  })
  next.addListener('playToEnd', () => {
    if (switching) return
    resetToStart()
    emit()
  })
  next.addListener('playingChange', ({ isPlaying }) => {
    if (switching || isPlaying || !playing) return
    const duration = next.duration
    const time = next.currentTime
    const ended =
      time > 0.05 && (!Number.isFinite(duration) || duration <= 0 || time >= duration - 0.25)
    if (!ended) return
    resetToStart()
    emit()
  })
  next.addListener('statusChange', ({ status }) => {
    if (status !== 'error') return
    playing = false
    progress = 0
    emit()
    Toast.show({ type: 'error', text2: '语音播放失败' })
  })
}

function isLocalUri(url: string) {
  return url.startsWith('file:') || url.startsWith('content:')
}

function audioExt(url: string) {
  const match = url.split('?')[0].match(/\.([a-z0-9]+)$/i)
  const ext = match?.[1]?.toLowerCase()
  if (ext && ['wav', 'caf', 'm4a', 'mp3', 'aac', 'mp4'].includes(ext)) return ext
  return 'wav'
}

async function resolvePlayable(url: string, headers?: Record<string, string>) {
  if (isLocalUri(url)) return url
  if (!FileSystem.cacheDirectory) return url

  const dir = `${FileSystem.cacheDirectory}chat-voices/`
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined)
  const id = url.split('/').filter(Boolean).pop()?.split('?')[0] || 'voice'
  const dest = `${dir}${id.replace(/[^\w.-]/g, '_')}.${audioExt(url)}`
  const existing = await FileSystem.getInfoAsync(dest)
  if (existing.exists && !existing.isDirectory && (existing.size ?? 0) > 44) {
    return existing.uri || dest
  }

  const result = await FileSystem.downloadAsync(url, dest, { headers: headers ?? {} })
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(dest, { idempotent: true })
    throw new Error(`voice download ${result.status}`)
  }
  const head = await FileSystem.readAsStringAsync(dest, { length: 80 }).catch(() => '')
  if (head.trim().startsWith('{')) {
    await FileSystem.deleteAsync(dest, { idempotent: true })
    throw new Error('voice payload is not audio')
  }
  return result.uri
}

async function ensureSource(url: string) {
  if (!player) {
    player = createVideoPlayer(url)
    currentUrl = url
    attach(player)
    return
  }
  if (currentUrl === url) return
  await player.replaceAsync(url)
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
      player.currentTime = 0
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
