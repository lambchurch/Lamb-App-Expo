import type * as ImagePicker from 'expo-image-picker'

const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif']
const VIDEO_EXT = ['mp4', 'mov', 'm4v', 'webm']

export type PickedMediaKind = 'image' | 'video'

export function fileExtension(name?: string | null) {
  const base = String(name || '')
    .split('?')[0]
    .split(/[/\\]/)
    .pop()
  if (!base) return ''
  const ext = base.split('.').pop()?.toLowerCase() || ''
  if (!ext || ext === base.toLowerCase()) return ''
  return ext
}

/** 只看文件名后缀。图片、视频走媒体消息，其余当普通文件。 */
export function mediaKindFromFileName(name?: string | null): PickedMediaKind | null {
  const ext = fileExtension(name)
  if (IMAGE_EXT.includes(ext)) return 'image'
  if (VIDEO_EXT.includes(ext)) return 'video'
  return null
}

export function documentToMediaAsset(input: {
  uri: string
  name: string
  mimeType?: string | null
  size?: number | null
  kind: PickedMediaKind
}): ImagePicker.ImagePickerAsset {
  const mime = input.mimeType || ''
  const mimeType =
    input.kind === 'video'
      ? mime.startsWith('video/')
        ? mime
        : 'video/mp4'
      : mime.startsWith('image/')
        ? mime
        : 'image/jpeg'
  return {
    uri: input.uri,
    mimeType,
    fileName: input.name,
    fileSize: input.size ?? undefined,
    width: 0,
    height: 0,
    type: input.kind,
  } as ImagePicker.ImagePickerAsset
}
