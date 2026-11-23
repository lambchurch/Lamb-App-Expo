import { AudioModule, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio'
import * as FileSystem from 'expo-file-system/legacy'
import { Platform } from 'react-native'

const ANDROID_RECORDING = {
  extension: '.m4a',
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: false,
  outputFormat: 'mpeg4',
  audioEncoder: 'aac',
  audioSource: 'mic',
}

const IOS_RECORDING = {
  extension: '.m4a',
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: false,
  outputFormat: 'aac ',
  audioQuality: 0x40,
  linearPCMBitDepth: 16,
  linearPCMIsBigEndian: false,
  linearPCMIsFloat: false,
}

type VoiceRecorder = {
  isRecording: boolean
  uri: string | null
  prepareToRecordAsync: () => Promise<void>
  record: () => void
  stop: () => Promise<void>
  release?: () => void
}

let active: VoiceRecorder | null = null
let starting: Promise<void> | null = null

type RecorderConstructor = new (options: object) => VoiceRecorder

function createVoiceRecorder(options: object) {
  const Recorder = (AudioModule as unknown as { AudioRecorder: RecorderConstructor }).AudioRecorder
  return new Recorder(options)
}

async function enableRecordingSession() {
  if (Platform.OS !== 'ios') return
  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
  })
}

async function restorePlaybackSession() {
  if (Platform.OS !== 'ios') return
  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    })
  } catch {
    // session already restored
  }
}

export async function startVoiceCapture() {
  await stopVoiceCapture()
  const permission = await requestRecordingPermissionsAsync()
  if (!permission.granted) throw new Error('permission')
  await enableRecordingSession()

  const options = Platform.OS === 'ios' ? IOS_RECORDING : ANDROID_RECORDING
  const recorder = createVoiceRecorder(options)
  const task = (async () => {
    await recorder.prepareToRecordAsync()
    if (active !== recorder) return
    recorder.record()
  })()
  active = recorder
  starting = task
  try {
    await task
  } catch (error) {
    if (active === recorder) active = null
    try {
      recorder.release?.()
    } catch {
      // recorder was not prepared
    }
    await restorePlaybackSession()
    throw error
  } finally {
    if (starting === task) starting = null
  }
}

export async function stopVoiceCapture() {
  const pending = starting
  starting = null
  if (pending) {
    try {
      await pending
    } catch {
      active = null
      await restorePlaybackSession()
      return null
    }
  }
  const recorder = active
  active = null
  if (!recorder) {
    await restorePlaybackSession()
    return null
  }
  try {
    if (recorder.isRecording) await recorder.stop()
  } catch {
    try {
      recorder.release?.()
    } catch {
      // already released
    }
    await restorePlaybackSession()
    return null
  }
  const uri = recorder.uri || null
  try {
    recorder.release?.()
  } catch {
    // already released
  }
  await restorePlaybackSession()
  if (!uri) return null
  const info = await FileSystem.getInfoAsync(uri)
  if (!info.exists || info.isDirectory || (info.size ?? 0) < 1024) return null
  return uri
}

export function voiceUploadMeta(uri: string) {
  const ext = (uri.split('.').pop()?.split('?')[0] || 'm4a').toLowerCase()
  const mime =
    ext === 'caf'
      ? 'audio/x-caf'
      : ext === 'mp3'
        ? 'audio/mpeg'
        : ext === 'wav'
          ? 'audio/wav'
          : ext === 'aac'
            ? 'audio/aac'
            : 'audio/mp4'
  return { name: `voice-${Date.now()}.${ext}`, type: mime }
}
