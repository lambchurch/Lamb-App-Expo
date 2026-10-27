import * as FileSystem from 'expo-file-system/legacy'
import { Image } from 'expo-image'
import { Asset, requestPermissionsAsync } from 'expo-media-library'
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  ActivityIndicator,
} from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle } from 'react-native-svg'

import Icons from '@/components/common/Icons'
import { useAppSelector } from '@/hooks/useRedux'
import { MediaContent, WSMessage, parseMediaExtra } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  onLongPress?: () => void
}

type AuthHeaders = Record<string, string> | undefined

const SCREEN = Dimensions.get('window')
const MAX_THUMB_WIDTH = 200
const MAX_THUMB_HEIGHT = 240
const DEFAULT_THUMB = { width: 200, height: 150 }

function mediaThumbSize(message: WSMessage, isVideo: boolean) {
  if (isVideo) return DEFAULT_THUMB
  const size = parseMediaExtra(message.extra)
  if (!size) return DEFAULT_THUMB
  const ratio = Math.min(MAX_THUMB_WIDTH / size.width, MAX_THUMB_HEIGHT / size.height)
  return {
    width: Math.max(1, Math.round(size.width * ratio)),
    height: Math.max(1, Math.round(size.height * ratio)),
  }
}

const VIDEO_EXTS = new Set(['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', '3gp', 'mpeg', 'mpg'])
const VIDEO_URL_RE = /\.(mp4|mov|m4v|webm|avi|mkv|3gp|mpeg|mpg)(\?|#|$)/i
const IMAGE_URL_RE = /\.(jpe?g|png|gif|webp|bmp|heic|heif)(\?|#|$)/i
const HLS_URL_RE = /\.m3u8(\?|#|$)/i

function firstMediaUrl(media: MediaContent, preferOriginal = false) {
  if (preferOriginal) return media.original || media.hd || media.thumbnail
  return media.thumbnail || media.hd || media.original
}

function normalizeExt(value?: string) {
  return (value || '').trim().toLowerCase().replace(/^\./, '')
}

function isVideoExt(ext?: string) {
  return VIDEO_EXTS.has(normalizeExt(ext))
}

function isVideoMedia(media: MediaContent) {
  if (media.type === 'video' || isVideoExt(media.mediaType)) return true
  if (media.type === 'image') return false
  return VIDEO_URL_RE.test(firstMediaUrl(media, true))
}

function isImageUrl(url: string) {
  return IMAGE_URL_RE.test(url)
}

function isLocalUri(url?: string | null) {
  if (!url) return false
  return url.startsWith('file:') || url.startsWith('content:') || url.startsWith('ph://')
}

function imageFileExt(url: string) {
  const match = url.match(/\.(jpe?g|png|gif|webp|bmp|heic|heif)(\?|#|$)/i)
  if (!match) return 'jpg'
  return match[1].toLowerCase().replace('jpeg', 'jpg')
}

async function ensureLocalImageFile(url: string, headers?: Record<string, string>) {
  if (url.startsWith('file:')) return url
  if (!FileSystem.cacheDirectory) throw new Error('本地缓存不可用')

  const dir = `${FileSystem.cacheDirectory}chat-saves/`
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined)

  const last = url.split('/').filter(Boolean).pop()?.split('?')[0] || `img-${Date.now()}`
  const safe = last.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
  const dest = /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(safe)
    ? `${dir}${safe}`
    : `${dir}${safe}.${imageFileExt(url)}`

  if (url.startsWith('ph:') || url.startsWith('content:')) {
    await FileSystem.copyAsync({ from: url, to: dest })
    return dest
  }

  const existing = await FileSystem.getInfoAsync(dest)
  if (existing.exists && 'size' in existing && (existing.size ?? 0) > 0) {
    return dest
  }

  const result = await FileSystem.downloadAsync(url, dest, { headers: headers ?? {} })
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(dest, { idempotent: true })
    throw new Error(
      result.status === 401 || result.status === 403 ? '登录已过期，无法保存' : '图片下载失败'
    )
  }
  return result.uri
}

function UploadProgressRing({ progress }: { progress: number }) {
  const size = 52
  const stroke = 3
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const p = Math.max(0, Math.min(100, progress))
  const offset = circumference * (1 - p / 100)

  return (
    <View style={styles.progressWrap} collapsable={false}>
      <View style={styles.progressTrack} />
      <Svg width={size} height={size} style={styles.progressSvg} pointerEvents="none">
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#fff"
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </Svg>
      <Text style={styles.progressText}>{Math.round(p)}%</Text>
    </View>
  )
}

function isAppFileUrl(url: string) {
  return /\/api\/im\/member\/files\//i.test(url)
}

function toVideoSource(uri: string): VideoSource {
  return {
    uri,
    contentType: HLS_URL_RE.test(uri)
      ? 'hls'
      : VIDEO_URL_RE.test(uri) || uri.startsWith('file:')
        ? 'auto'
        : 'progressive',
  }
}

function formatVideoError(message?: string) {
  if (!message) return '视频无法播放'
  if (/operation could not be completed/i.test(message)) {
    return '视频无法播放，请确认已登录且文件是可播放的 mp4/mov'
  }
  if (
    /NO_EXCEEDS_CAPABILITIES|MediaCodecVideoRenderer|dolby-vision|Decoder failed|goldfish|hevc|dvhe/i.test(
      message
    )
  ) {
    return '当前设备无法播放该视频（杜比视界/HDR HEVC）。模拟器不支持该编码，请用安卓真机，或重新发送后再看。'
  }
  return '视频无法播放'
}

/** 下载地址没有后缀时，用 mediaType（如 mov）落到本地再播 */
async function resolvePlayableUri(
  url: string,
  mediaType?: string,
  headers?: Record<string, string>
) {
  const ext = isVideoExt(mediaType) ? normalizeExt(mediaType) : 'mp4'
  const needsDownload = isAppFileUrl(url) || (!VIDEO_URL_RE.test(url) && !url.startsWith('file:'))
  if (!needsDownload) return url

  if (!FileSystem.cacheDirectory) {
    throw new Error('本地缓存不可用')
  }

  const dir = `${FileSystem.cacheDirectory}chat-videos/`
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined)

  const id = url.split('/').filter(Boolean).pop()?.split('?')[0] || 'video'
  const dest = `${dir}${id}.${ext}`
  const existing = await FileSystem.getInfoAsync(dest)
  if (existing.exists && 'size' in existing && (existing.size ?? 0) > 2048) {
    return dest
  }

  const result = await FileSystem.downloadAsync(url, dest, { headers: headers ?? {} })
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(dest, { idempotent: true })
    if (result.status === 401 || result.status === 403) {
      throw new Error('登录已过期，无法播放视频')
    }
    throw new Error(`视频下载失败 (${result.status})`)
  }

  const mime =
    result.mimeType || result.headers?.['Content-Type'] || result.headers?.['content-type'] || ''
  const downloaded = await FileSystem.getInfoAsync(dest)
  const size = downloaded.exists && 'size' in downloaded ? (downloaded.size ?? 0) : 0
  if (mime.includes('json') || size < 2048) {
    const head = await FileSystem.readAsStringAsync(dest, { length: 160 }).catch(() => '')
    if (head.trim().startsWith('{')) {
      await FileSystem.deleteAsync(dest, { idempotent: true })
      if (head.includes('50018') || /login/i.test(head)) {
        throw new Error('登录已过期，无法播放视频')
      }
      throw new Error('服务器未返回视频文件')
    }
  }

  return result.uri
}

/** 先解析 URI，再创建 player，避免 Android ExoPlayer Surface 在 Released 态被 setSurface。 */
function PreparedVideoView({
  uri,
  onReady,
  onError,
}: {
  uri: string
  onReady: () => void
  onError: (message: string) => void
}) {
  const player = useVideoPlayer(toVideoSource(uri), p => {
    p.loop = false
  })

  useEffect(() => {
    let cancelled = false
    const sub = player.addListener('statusChange', ({ status, error }) => {
      if (cancelled) return
      if (error) {
        const msg = error.message || ''
        if (/setSurface\(\) is valid only/i.test(msg)) return
        onError(formatVideoError(msg))
        return
      }
      if (status === 'readyToPlay') {
        onReady()
        try {
          player.play()
        } catch {
          // player already released
        }
      }
    })
    return () => {
      cancelled = true
      sub.remove()
      try {
        player.pause()
      } catch {
        // player already released
      }
    }
  }, [player, onReady, onError])

  return (
    <VideoView
      player={player}
      style={styles.fullscreenVideo}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: false }}
      useExoShutter={false}
      onFirstFrameRender={onReady}
      {...(Platform.OS === 'android' ? { surfaceType: 'textureView' as const } : {})}
    />
  )
}

/** 全屏视频播放。VideoView 保持可见以免 Android Surface 被释放。 */
function VideoPreview({
  url,
  mediaType,
  headers,
  onClose,
}: {
  url: string
  mediaType?: string
  headers?: Record<string, string>
  onClose: () => void
}) {
  const [playUri, setPlayUri] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setPlayUri(null)
    setErrorMsg(null)
    setLoading(true)

    ;(async () => {
      try {
        const uri = await resolvePlayableUri(url, mediaType, headers)
        if (cancelled) return
        setPlayUri(uri)
      } catch (e: any) {
        if (!cancelled) {
          setLoading(false)
          setErrorMsg(formatVideoError(e?.message))
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [url, mediaType, headers])

  const handleReady = useCallback(() => setLoading(false), [])
  const handleError = useCallback((message: string) => {
    setLoading(false)
    setErrorMsg(message)
  }, [])

  return (
    <Modal
      visible
      animationType={Platform.OS === 'android' ? 'none' : 'fade'}
      transparent={false}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.videoModal}>
        {playUri && !errorMsg ? (
          <PreparedVideoView uri={playUri} onReady={handleReady} onError={handleError} />
        ) : null}
        {loading && !errorMsg ? (
          <ActivityIndicator color="#fff" size="large" style={styles.posterSpinner} />
        ) : null}
        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
          <Icons.Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>
      </View>
    </Modal>
  )
}

/** 全屏可缩放图片预览，类似微信效果 */
function ImagePreview({
  url,
  headers,
  onClose,
}: {
  url: string
  headers?: Record<string, string>
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const [saving, setSaving] = useState(false)
  const [hint, setHint] = useState('')
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scale = useSharedValue(1)
  const savedScale = useSharedValue(1)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const savedX = useSharedValue(0)
  const savedY = useSharedValue(0)

  const showHint = useCallback((text: string) => {
    if (hintTimer.current) clearTimeout(hintTimer.current)
    setHint(text)
    hintTimer.current = setTimeout(() => setHint(''), 1600)
  }, [])

  useEffect(() => {
    return () => {
      if (hintTimer.current) clearTimeout(hintTimer.current)
    }
  }, [])

  const saveToAlbum = useCallback(async () => {
    if (saving) return
    setSaving(true)
    try {
      const permission = await requestPermissionsAsync(true)
      if (!permission.granted) {
        showHint('请允许保存图片到相册')
        return
      }
      const localUri = await ensureLocalImageFile(url, headers)
      await Asset.create(localUri)
      showHint('已保存')
    } catch (err: any) {
      showHint(err?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }, [headers, saving, showHint, url])

  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .onEnd(() => {
      runOnJS(onClose)()
    })

  // 双击缩放
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onStart(e => {
      if (savedScale.value > 1) {
        // 已放大 → 双击复位
        scale.value = withTiming(1)
        savedScale.value = 1
        translateX.value = withTiming(0)
        translateY.value = withTiming(0)
        savedX.value = 0
        savedY.value = 0
      } else {
        // 未放大 → 双击放大 2 倍，以点击位置为中心
        const newScale = 2
        scale.value = withTiming(newScale)
        savedScale.value = newScale
        const dx = (SCREEN.width / 2 - e.x) * (newScale - 1)
        const dy = (SCREEN.height / 2 - e.y) * (newScale - 1)
        translateX.value = withTiming(dx)
        translateY.value = withTiming(dy)
        savedX.value = dx
        savedY.value = dy
      }
    })

  // 捏合缩放
  const pinch = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value
    })
    .onUpdate(e => {
      scale.value = savedScale.value * e.scale
    })
    .onEnd(() => {
      // 缩放小于 1 时弹回原始大小
      if (scale.value < 1) {
        scale.value = withTiming(1)
        translateX.value = withTiming(0)
        translateY.value = withTiming(0)
        savedX.value = 0
        savedY.value = 0
      }
      savedScale.value = scale.value
    })

  // 拖动平移（缩放后才能拖动；未缩放时下滑关闭）
  const pan = Gesture.Pan()
    .minPointers(1)
    .maxPointers(2)
    .onStart(() => {
      savedX.value = translateX.value
      savedY.value = translateY.value
    })
    .onUpdate(e => {
      if (scale.value > 1) {
        translateX.value = savedX.value + e.translationX
        translateY.value = savedY.value + e.translationY
      } else {
        // 未缩放：只允许纵向拖动，下滑关闭
        translateY.value = e.translationY
      }
    })
    .onEnd(e => {
      if (scale.value <= 1) {
        // 下滑超过 100px 触发关闭
        if (Math.abs(e.translationY) > 100) {
          runOnJS(onClose)()
        } else {
          translateX.value = withTiming(0)
          translateY.value = withTiming(0)
        }
      }
      savedX.value = translateX.value
      savedY.value = translateY.value
    })

  const composedGesture = Gesture.Race(
    Gesture.Exclusive(doubleTap, singleTap),
    Gesture.Simultaneous(pinch, pan)
  )

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ] as any,
  }))

  return (
    <Modal visible animationType="fade" transparent statusBarTranslucent onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill}>
        <GestureHandlerRootView style={StyleSheet.absoluteFill}>
          <View style={[StyleSheet.absoluteFill, styles.modalBg]} />
          <GestureDetector gesture={composedGesture}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.center, animatedStyle]}>
              <Image
                source={{ uri: url, headers }}
                style={{ width: SCREEN.width, height: SCREEN.height }}
                contentFit="contain"
              />
            </Animated.View>
          </GestureDetector>
        </GestureHandlerRootView>
        {hint ? (
          <View style={styles.saveHint} pointerEvents="none">
            <Text style={styles.saveHintText}>{hint}</Text>
          </View>
        ) : null}
        <TouchableOpacity
          style={[styles.saveBtn, { bottom: Math.max(insets.bottom, 16) + 12 }]}
          onPress={saveToAlbum}
          activeOpacity={0.7}
          hitSlop={12}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Icons.Ionicons name="download-outline" size={28} color="#fff" />
          )}
        </TouchableOpacity>
      </View>
    </Modal>
  )
}

export default function MediaMessage({ message, onLongPress }: Props) {
  const token = useAppSelector((state: any) => state.user.token)
  const headers = useMemo<AuthHeaders>(
    () => (token ? { 'X-Token': String(token) } : undefined),
    [token]
  )
  const media = message.media
  const isVideo = media ? isVideoMedia(media) : false
  const uploading = message.uploadStatus === 'uploading'
  const [visible, setVisible] = useState(false)
  if (!media) return null

  const { width, height } = mediaThumbSize(message, isVideo)
  const playUrl = firstMediaUrl(media, true)
  const thumbUrl = firstMediaUrl(media)
  const coverUri = !isVideo || isImageUrl(thumbUrl) ? thumbUrl || null : null
  const failed = message.uploadStatus === 'failed'
  const imageHeaders = isLocalUri(coverUri) ? undefined : headers

  return (
    <>
      <TouchableOpacity
        activeOpacity={uploading ? 1 : 0.7}
        onPress={() => !uploading && !failed && setVisible(true)}
        onLongPress={onLongPress}
        delayLongPress={350}
      >
        <View style={[styles.thumbWrap, { width, height }]}>
          {coverUri ? (
            <Image
              source={{ uri: coverUri, headers: imageHeaders }}
              style={[
                styles.thumbImage,
                { width, height },
                (uploading || failed) && styles.thumbDimmed,
              ]}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={200}
            />
          ) : (
            <View style={[styles.thumbImage, { width, height, backgroundColor: '#111' }]} />
          )}
          {isVideo && !uploading && !failed ? (
            <View style={styles.playBtn} pointerEvents="none">
              <Icons.Ionicons name="play" size={22} color="#fff" />
            </View>
          ) : null}
          {uploading ? <UploadProgressRing progress={message.uploadProgress ?? 0} /> : null}
          {failed ? (
            <View style={styles.playBtn} pointerEvents="none">
              <Icons.Ionicons name="alert" size={22} color="#fff" />
            </View>
          ) : null}
        </View>
      </TouchableOpacity>

      {!isVideo && visible && (
        <ImagePreview url={playUrl} headers={imageHeaders} onClose={() => setVisible(false)} />
      )}
      {isVideo && visible && (
        <VideoPreview
          url={playUrl}
          mediaType={media.mediaType}
          headers={headers}
          onClose={() => setVisible(false)}
        />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  thumbWrap: {
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#111',
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbImage: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  thumbDimmed: {
    opacity: 0.45,
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressWrap: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  progressSvg: {
    position: 'absolute',
    transform: [{ rotate: '-90deg' }],
  },
  progressText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  videoModal: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenVideo: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: SCREEN.width,
    height: SCREEN.height,
    backgroundColor: 'transparent',
  },
  posterSpinner: {
    zIndex: 2,
  },
  errorText: {
    position: 'absolute',
    bottom: 80,
    color: '#fff',
    paddingHorizontal: 16,
    textAlign: 'center',
  },
  modalBg: {
    backgroundColor: '#000',
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 56 : 40,
    right: 16,
    zIndex: 10,
  },
  saveBtn: {
    position: 'absolute',
    right: 20,
    zIndex: 100,
    elevation: 100,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(128,128,128,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveHint: {
    position: 'absolute',
    alignSelf: 'center',
    top: '46%',
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    zIndex: 21,
  },
  saveHintText: {
    color: '#fff',
    fontSize: 15,
  },
})
