import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import type * as ImagePicker from 'expo-image-picker'
import { Video } from 'react-native-compressor'

const MAX_IMAGE_EDGE = 1280
const JPEG_QUALITY = 0.7
const SKIP_IMAGE_BYTES = 200 * 1024
const SKIP_VIDEO_BYTES = 2 * 1024 * 1024

export type PreparedChatMedia = {
  uri: string
  mimeType: string
  name: string
  width?: number
  height?: number
}

/** 让出一帧给列表画出占位气泡，再开始压缩/上传。 */
export function yieldToUI() {
  return new Promise<void>(resolve => {
    requestAnimationFrame(() => setTimeout(resolve, 0))
  })
}

export function isPickedVideo(asset: ImagePicker.ImagePickerAsset) {
  return asset.mimeType?.startsWith('video/') || asset.type === 'video'
}

function sizeFromAsset(asset: ImagePicker.ImagePickerAsset) {
  const width = asset.width || undefined
  const height = asset.height || undefined
  if (!width || !height) return {}
  return { width, height }
}

function imageSizeAfterCompress(width?: number, height?: number) {
  if (!width || !height) return {}
  const longest = Math.max(width, height)
  if (longest <= MAX_IMAGE_EDGE) return { width, height }
  const ratio = MAX_IMAGE_EDGE / longest
  return {
    width: Math.round(width * ratio),
    height: Math.round(height * ratio),
  }
}

function fallbackFromAsset(
  asset: ImagePicker.ImagePickerAsset,
  isVideo: boolean
): PreparedChatMedia {
  return {
    uri: asset.uri,
    mimeType: asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'),
    name:
      asset.fileName || `${isVideo ? 'video' : 'image'}_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
    ...sizeFromAsset(asset),
  }
}

async function compressChatImage(asset: ImagePicker.ImagePickerAsset): Promise<PreparedChatMedia> {
  if ((asset.fileSize ?? Infinity) < SKIP_IMAGE_BYTES) {
    return fallbackFromAsset(asset, false)
  }

  const context = ImageManipulator.manipulate(asset.uri)
  const width = asset.width || 0
  const height = asset.height || 0
  if (Math.max(width, height) > MAX_IMAGE_EDGE) {
    if (width >= height) context.resize({ width: MAX_IMAGE_EDGE })
    else context.resize({ height: MAX_IMAGE_EDGE })
  }

  const image = await context.renderAsync()
  try {
    const saved = await image.saveAsync({
      compress: JPEG_QUALITY,
      format: SaveFormat.JPEG,
    })
    return {
      uri: saved.uri,
      mimeType: 'image/jpeg',
      name: `image_${Date.now()}.jpg`,
      ...imageSizeAfterCompress(saved.width || asset.width, saved.height || asset.height),
    }
  } finally {
    try {
      context.release()
    } catch {
      // already released
    }
    try {
      image.release()
    } catch {
      // already released
    }
  }
}

async function compressChatVideo(asset: ImagePicker.ImagePickerAsset): Promise<PreparedChatMedia> {
  if ((asset.fileSize ?? Infinity) < SKIP_VIDEO_BYTES) {
    return fallbackFromAsset(asset, true)
  }

  const compressedUri = await Video.compress(asset.uri, {
    compressionMethod: 'auto',
    maxSize: 1280,
    bitrate: 1_500_000,
    minimumFileSizeForCompress: 2,
  })

  return {
    uri: compressedUri,
    mimeType: 'video/mp4',
    name: `video_${Date.now()}.mp4`,
    ...sizeFromAsset(asset),
  }
}

export async function prepareChatMedia(
  asset: ImagePicker.ImagePickerAsset
): Promise<PreparedChatMedia> {
  const isVideo = isPickedVideo(asset)
  try {
    return isVideo ? await compressChatVideo(asset) : await compressChatImage(asset)
  } catch (err) {
    __DEV__ && console.warn('[compress] 压缩失败，改用原文件', err)
    return fallbackFromAsset(asset, isVideo)
  }
}
