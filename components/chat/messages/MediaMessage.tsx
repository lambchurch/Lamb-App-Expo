import * as FileSystem from 'expo-file-system/legacy'
import { Image } from 'expo-image'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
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
import {
  FlatList,
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler'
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
import { MediaContent, WSMessage, parseMediaExtra, parseVideoCover } from '@/types/message'
import { copyChatImageToClipboard } from '@/utils/clipboardImage'

interface Props {
  message: WSMessage
  isMine: boolean
  onLongPress?: () => void
  /** 当前会话消息，用于预览时左右滑动切换图片 */
  allMessages?: WSMessage[]
}

type GalleryImage = {
  id: string
  url: string
}

type AuthHeaders = Record<string, string> | undefined

const SCREEN = Dimensions.get('window')
const MAX_THUMB_WIDTH = 200
const MAX_THUMB_HEIGHT = 240
const DEFAULT_THUMB = { width: 200, height: 150 }

function mediaThumbSize(message: WSMessage) {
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

type AlbumImageKind = 'jpg' | 'png' | 'gif' | 'heic' | 'webp' | 'bmp' | 'unknown'

function decodeBase64(value: string) {
  const binary = globalThis.atob(value.replace(/\s/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function hasBytes(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, index) => bytes[offset + index] === byte)
}

/** 相册按后缀判断格式。地址没有后缀时会先被存成 jpg，webp/heic/png 会被系统拒绝。 */
function detectImageKind(bytes: Uint8Array): AlbumImageKind {
  if (hasBytes(bytes, [0xff, 0xd8, 0xff])) return 'jpg'
  if (hasBytes(bytes, [0x89, 0x50, 0x4e, 0x47])) return 'png'
  if (hasBytes(bytes, [0x47, 0x49, 0x46, 0x38])) return 'gif'
  if (hasBytes(bytes, [0x42, 0x4d])) return 'bmp'
  if (hasBytes(bytes, [0x52, 0x49, 0x46, 0x46]) && hasBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'webp'
  }
  const brand = String.fromCharCode(...bytes.slice(4, 12))
  if (brand.startsWith('ftyp')) {
    if (/avif/i.test(brand)) return 'unknown'
    if (/heic|heix|heif|mif1|msf1/i.test(brand)) return 'heic'
  }
  return 'unknown'
}

async function prepareAlbumImage(uri: string) {
  if (Platform.OS !== 'ios') return uri
  const head = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
    position: 0,
    length: 16,
  })
  const kind = detectImageKind(decodeBase64(head))
  if (kind === 'jpg' || kind === 'png' || kind === 'gif' || kind === 'heic') {
    if (uri.toLowerCase().endsWith(`.${kind}`)) return uri
    const dest = `${uri.replace(/\.[a-z0-9]+$/i, '')}.${kind}`
    await FileSystem.deleteAsync(dest, { idempotent: true })
    await FileSystem.copyAsync({ from: uri, to: dest })
    return dest
  }
  try {
    const loaded = await Image.loadAsync(uri)
    const rendered = await ImageManipulator.manipulate(loaded).renderAsync()
    const saved = await rendered.saveAsync({ compress: 0.95, format: SaveFormat.JPEG })
    return saved.uri
  } catch {
    if (uri.includes('/chat-saves/')) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined)
    }
    throw new Error('这张图片无法保存到相册')
  }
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

async function ensureLocalVideoFile(
  url: string,
  mediaType?: string,
  headers?: Record<string, string>
) {
  if (HLS_URL_RE.test(url)) throw new Error('这个视频无法保存到相册')
  if (url.startsWith('file:')) return url
  if (!FileSystem.cacheDirectory) throw new Error('本地缓存不可用')

  const ext = isVideoExt(mediaType) ? normalizeExt(mediaType) : 'mp4'
  const dir = `${FileSystem.cacheDirectory}chat-saves/`
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined)
  const id = url.split('/').filter(Boolean).pop()?.split('?')[0] || `video-${Date.now()}`
  const safe = id.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
  const dest = /\.(mp4|mov|m4v)$/i.test(safe) ? `${dir}${safe}` : `${dir}${safe}.${ext}`
  const existing = await FileSystem.getInfoAsync(dest)
  if (existing.exists && 'size' in existing && (existing.size ?? 0) > 2048) return dest

  const result = await FileSystem.downloadAsync(url, dest, { headers: headers ?? {} })
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(dest, { idempotent: true })
    throw new Error(
      result.status === 401 || result.status === 403 ? '登录已过期，无法保存' : '视频下载失败'
    )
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
  const insets = useSafeAreaInsets()
  const [playUri, setPlayUri] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [hint, setHint] = useState('')
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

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
    if (saving || !url) return
    setSaving(true)
    try {
      const permission = await requestPermissionsAsync(true)
      if (!permission.granted) {
        showHint('请允许保存视频到相册')
        return
      }
      const localUri = await ensureLocalVideoFile(url, mediaType, headers)
      await Asset.create(localUri)
      showHint('已保存')
    } catch (err: any) {
      const message = String(err?.message || '')
      showHint(
        /3302|PHPhotosErrorDomain/.test(message)
          ? '系统相册无法保存这个视频'
          : message || '保存失败'
      )
    } finally {
      setSaving(false)
    }
  }, [headers, mediaType, saving, showHint, url])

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
        {hint ? (
          <View style={styles.saveHint} pointerEvents="none">
            <Text style={styles.saveHintText}>{hint}</Text>
          </View>
        ) : null}
        <TouchableOpacity
          style={[styles.closeBtn, Platform.OS === 'ios' ? { top: insets.top + 48 } : null]}
          onPress={onClose}
          hitSlop={12}
        >
          <Icons.Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.saveBtn,
            {
              bottom: insets.bottom + (Platform.OS === 'ios' ? 72 : 80),
            },
          ]}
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

function ZoomablePage({
  url,
  headers,
  onClose,
  onZoomChange,
}: {
  url: string
  headers?: Record<string, string>
  onClose: () => void
  onZoomChange: (zoomed: boolean) => void
}) {
  const scale = useSharedValue(1)
  const savedScale = useSharedValue(1)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const savedX = useSharedValue(0)
  const savedY = useSharedValue(0)

  useEffect(() => {
    scale.value = 1
    savedScale.value = 1
    translateX.value = 0
    translateY.value = 0
    savedX.value = 0
    savedY.value = 0
  }, [savedScale, savedX, savedY, scale, translateX, translateY, url])

  const reportZoom = (zoomed: boolean) => {
    onZoomChange(zoomed)
  }

  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .maxDistance(12)
    .onEnd(() => {
      runOnJS(onClose)()
    })

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onStart(e => {
      if (savedScale.value > 1) {
        scale.value = withTiming(1)
        savedScale.value = 1
        translateX.value = withTiming(0)
        translateY.value = withTiming(0)
        savedX.value = 0
        savedY.value = 0
        runOnJS(reportZoom)(false)
      } else {
        const newScale = 2
        scale.value = withTiming(newScale)
        savedScale.value = newScale
        const dx = (SCREEN.width / 2 - e.x) * (newScale - 1)
        const dy = (SCREEN.height / 2 - e.y) * (newScale - 1)
        translateX.value = withTiming(dx)
        translateY.value = withTiming(dy)
        savedX.value = dx
        savedY.value = dy
        runOnJS(reportZoom)(true)
      }
    })

  const pinch = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value
    })
    .onUpdate(e => {
      scale.value = savedScale.value * e.scale
    })
    .onEnd(() => {
      if (scale.value < 1) {
        scale.value = withTiming(1)
        translateX.value = withTiming(0)
        translateY.value = withTiming(0)
        savedX.value = 0
        savedY.value = 0
        savedScale.value = 1
        runOnJS(reportZoom)(false)
        return
      }
      savedScale.value = scale.value
      runOnJS(reportZoom)(scale.value > 1)
    })

  const pan = Gesture.Pan()
    .manualActivation(true)
    .onTouchesMove((_event, state) => {
      if (scale.value > 1) state.activate()
      else state.fail()
    })
    .onStart(() => {
      savedX.value = translateX.value
      savedY.value = translateY.value
    })
    .onUpdate(e => {
      translateX.value = savedX.value + e.translationX
      translateY.value = savedY.value + e.translationY
    })

  const dismiss = Gesture.Pan()
    .activeOffsetY([-16, 16])
    .failOffsetX([-20, 20])
    .onUpdate(e => {
      if (scale.value > 1) return
      translateY.value = e.translationY
    })
    .onEnd(e => {
      if (scale.value > 1) return
      if (Math.abs(e.translationY) > 120) {
        runOnJS(onClose)()
        return
      }
      translateY.value = withTiming(0)
    })

  const composedGesture = Gesture.Simultaneous(
    pinch,
    pan,
    dismiss,
    Gesture.Exclusive(doubleTap, singleTap)
  )

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ] as const,
  }))

  return (
    <View style={{ width: SCREEN.width, height: SCREEN.height }}>
      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.center, animatedStyle]}>
          <Image
            source={{ uri: url, headers }}
            style={{ width: SCREEN.width, height: SCREEN.height }}
            contentFit="contain"
          />
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

/** 全屏图片预览。左右滑动切换同一段聊天里的上一张、下一张图片。 */
function ImagePreview({
  images,
  initialIndex,
  headers,
  onClose,
}: {
  images: GalleryImage[]
  initialIndex: number
  headers?: Record<string, string>
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const [index, setIndex] = useState(initialIndex)
  const [zoomed, setZoomed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copying, setCopying] = useState(false)
  const [hint, setHint] = useState('')
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const current = images[index] || images[initialIndex]
  const imageHeaders = current && isLocalUri(current.url) ? undefined : headers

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
    if (saving || !current?.url) return
    setSaving(true)
    try {
      const permission = await requestPermissionsAsync(true)
      if (!permission.granted) {
        showHint('请允许保存图片到相册')
        return
      }
      const localUri = await ensureLocalImageFile(current.url, imageHeaders)
      const albumUri = await prepareAlbumImage(localUri)
      await Asset.create(albumUri)
      showHint('已保存')
    } catch (err: any) {
      const message = String(err?.message || '')
      showHint(
        /3302|PHPhotosErrorDomain/.test(message)
          ? '系统相册无法保存这张图片'
          : message || '保存失败'
      )
    } finally {
      setSaving(false)
    }
  }, [current?.url, imageHeaders, saving, showHint])

  const copyImage = useCallback(async () => {
    if (copying || saving || !current?.url) return
    setCopying(true)
    try {
      await copyChatImageToClipboard(current.url, imageHeaders)
      showHint('已复制')
    } catch (err: any) {
      showHint(err?.message || '复制失败')
    } finally {
      setCopying(false)
    }
  }, [copying, current?.url, imageHeaders, saving, showHint])

  return (
    <Modal visible animationType="fade" transparent statusBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={[StyleSheet.absoluteFill, styles.modalBg]}>
        <FlatList
          data={images}
          horizontal
          pagingEnabled
          bounces={images.length > 1}
          scrollEnabled={!zoomed}
          initialScrollIndex={initialIndex}
          showsHorizontalScrollIndicator={false}
          keyExtractor={item => item.id}
          getItemLayout={(_data, itemIndex) => ({
            length: SCREEN.width,
            offset: SCREEN.width * itemIndex,
            index: itemIndex,
          })}
          onMomentumScrollEnd={event => {
            const next = Math.round(event.nativeEvent.contentOffset.x / SCREEN.width)
            setIndex(Math.min(images.length - 1, Math.max(0, next)))
            setZoomed(false)
          }}
          renderItem={({ item }) => (
            <ZoomablePage
              url={item.url}
              headers={isLocalUri(item.url) ? undefined : headers}
              onClose={onClose}
              onZoomChange={setZoomed}
            />
          )}
          windowSize={3}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
        />
        {hint ? (
          <View style={styles.saveHint} pointerEvents="none">
            <Text style={styles.saveHintText}>{hint}</Text>
          </View>
        ) : null}
        <TouchableOpacity
          style={[styles.saveBtn, styles.copyBtn, { bottom: Math.max(insets.bottom, 16) + 12 }]}
          onPress={copyImage}
          activeOpacity={0.7}
          hitSlop={12}
          disabled={copying || saving}
        >
          {copying ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Icons.Ionicons name="copy-outline" size={24} color="#fff" />
          )}
        </TouchableOpacity>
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
      </GestureHandlerRootView>
    </Modal>
  )
}

export default function MediaMessage({ message, onLongPress, allMessages }: Props) {
  const token = useAppSelector((state: any) => state.user.token)
  const headers = useMemo<AuthHeaders>(
    () => (token ? { 'X-Token': String(token) } : undefined),
    [token]
  )
  const media = message.media
  const isVideo = media ? isVideoMedia(media) : false
  const uploading = message.uploadStatus === 'uploading'
  const [visible, setVisible] = useState(false)
  const gallery = useMemo(() => {
    const source = allMessages?.length ? allMessages : [message]
    return source
      .filter(
        item =>
          item.ctype === 'media' &&
          item.media &&
          !isVideoMedia(item.media) &&
          item.uploadStatus !== 'uploading' &&
          item.uploadStatus !== 'failed'
      )
      .map(item => ({
        id: String(item.id),
        url: firstMediaUrl(item.media as MediaContent, true),
      }))
      .filter(item => item.url)
  }, [allMessages, message])
  if (!media) return null

  const { width, height } = mediaThumbSize(message)
  const playUrl = firstMediaUrl(media, true)
  const thumbUrl = firstMediaUrl(media)
  const coverFromExtra = isVideo ? parseVideoCover(message.extra) : undefined
  const coverUri = coverFromExtra || (!isVideo || isImageUrl(thumbUrl) ? thumbUrl || null : null)
  const failed = message.uploadStatus === 'failed'
  const imageHeaders = isLocalUri(coverUri) ? undefined : headers
  const previewImages =
    gallery.some(item => item.id === String(message.id)) || !playUrl
      ? gallery
      : [...gallery, { id: String(message.id || playUrl), url: playUrl }]
  const initialIndex = Math.max(
    0,
    previewImages.findIndex(item => item.id === String(message.id))
  )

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
        <ImagePreview
          images={previewImages}
          initialIndex={initialIndex}
          headers={imageHeaders}
          onClose={() => setVisible(false)}
        />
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
    top: 40,
    right: 16,
    zIndex: 10,
  },
  copyBtn: {
    right: 76,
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
