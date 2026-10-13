import * as FileSystem from 'expo-file-system/legacy'
import { Image } from 'expo-image'
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video'
import { useEffect, useMemo, useState } from 'react'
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
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from 'react-native-reanimated'

import Svg, { Circle } from 'react-native-svg'

import Icons from '@/components/common/Icons'
import { useAppSelector } from '@/hooks/useRedux'
import { MediaContent, WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
}

type AuthHeaders = Record<string, string> | undefined

const SCREEN = Dimensions.get('window')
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

function isLocalUri(url?: string) {
  if (!url) return false
  return url.startsWith('file:') || url.startsWith('content:') || url.startsWith('ph://')
}

function UploadProgressRing({ progress }: { progress: number }) {
  const size = 48
  const stroke = 3
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const p = Math.max(0, Math.min(100, progress))
  const offset = circumference * (1 - p / 100)

  return (
    <View style={styles.progressWrap}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={stroke}
          fill="none"
        />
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
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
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
  return message
}

/** 下载地址没有后缀时，用 mediaType（如 mov）落到本地再播 */
async function resolvePlayableUri(url: string, mediaType?: string, headers?: Record<string, string>) {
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

/** 全屏视频播放。不要放进透明 Modal / overflow:hidden，Android SurfaceView 会被挡住。 */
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
  const player = useVideoPlayer(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    const sub = player.addListener('statusChange', ({ status, error }) => {
      if (cancelled) return
      if (error) {
        setLoading(false)
        setErrorMsg(formatVideoError(error.message))
        return
      }
      if (status === 'readyToPlay') {
        setLoading(false)
        player.play()
      }
      if (status === 'loading') setLoading(true)
    })

    ;(async () => {
      try {
        const uri = await resolvePlayableUri(url, mediaType, headers)
        if (cancelled) return
        await player.replaceAsync(toVideoSource(uri))
      } catch (e: any) {
        if (!cancelled) {
          setLoading(false)
          setErrorMsg(formatVideoError(e?.message))
        }
      }
    })()

    return () => {
      cancelled = true
      sub.remove()
    }
  }, [player, url, mediaType, headers])

  const handleClose = () => {
    player.pause()
    onClose()
  }

  return (
    <Modal
      visible
      animationType="fade"
      transparent={false}
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.videoModal}>
        <VideoView
          player={player}
          style={styles.fullscreenVideo}
          contentFit="contain"
          nativeControls
          fullscreenOptions={{ enable: true }}
          {...(Platform.OS === 'android' ? { surfaceType: 'textureView' as const } : {})}
        />
        {loading && !errorMsg && (
          <View style={styles.centerOverlay} pointerEvents="none">
            <ActivityIndicator color="#fff" />
          </View>
        )}
        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
        <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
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
  const scale = useSharedValue(1)
  const savedScale = useSharedValue(1)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const savedX = useSharedValue(0)
  const savedY = useSharedValue(0)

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

  const composedGesture = Gesture.Race(doubleTap, Gesture.Simultaneous(pinch, pan))

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ] as any,
  }))

  return (
    <Modal visible animationType="fade" transparent statusBarTranslucent>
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
      {/* 关闭按钮 */}
      <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
        <Icons.Ionicons name="close" size={28} color="#fff" />
      </TouchableOpacity>
    </Modal>
  )
}

export default function MediaMessage({ message }: Props) {
  const token = useAppSelector((state: any) => state.user.token)
  const headers = useMemo<AuthHeaders>(
    () => (token ? { 'X-Token': String(token) } : undefined),
    [token]
  )
  const media = message.media
  const [visible, setVisible] = useState(false)
  if (!media) return null

  const isVideo = isVideoMedia(media)
  const width = 200
  const height = 150
  const thumbUrl = firstMediaUrl(media)
  const playUrl = firstMediaUrl(media, true)
  const uploading = message.uploadStatus === 'uploading'
  const failed = message.uploadStatus === 'failed'
  const imageHeaders = isLocalUri(thumbUrl) ? undefined : headers

  return (
    <>
      <TouchableOpacity
        activeOpacity={uploading ? 1 : 0.7}
        onPress={() => !uploading && !failed && setVisible(true)}
      >
        <View style={[styles.thumb, { width, height }]}>
          {!isVideo || isLocalUri(thumbUrl) || isImageUrl(thumbUrl) ? (
            <Image
              source={{ uri: thumbUrl, headers: imageHeaders }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              transition={200}
            />
          ) : (
            <View style={styles.videoPlaceholder} />
          )}
          {isVideo && !uploading && (
            <View style={styles.playOverlay} pointerEvents="none">
              <View style={styles.playBtn}>
                <Icons.Ionicons name="play" size={22} color="#fff" />
              </View>
            </View>
          )}
          {(uploading || failed) && (
            <View style={styles.uploadMask} pointerEvents="none">
              {uploading ? (
                <UploadProgressRing progress={message.uploadProgress ?? 0} />
              ) : (
                <View style={styles.playBtn}>
                  <Icons.Ionicons name="alert" size={22} color="#fff" />
                </View>
              )}
            </View>
          )}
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
  thumb: {
    overflow: 'hidden',
    backgroundColor: '#111',
    borderRadius: 8,
  },
  videoPlaceholder: {
    flex: 1,
    backgroundColor: '#111',
  },
  playOverlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -20 }, { translateY: -20 }],
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadMask: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressWrap: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressText: {
    position: 'absolute',
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  videoModal: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenVideo: {
    width: SCREEN.width,
    height: SCREEN.height,
    backgroundColor: '#000',
  },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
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
})
