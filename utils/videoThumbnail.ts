import * as VideoThumbnails from 'expo-video-thumbnails'

import { uploadFileWithProgress } from '@/services/file.service'

export type VideoCover = {
  uri: string
  width: number
  height: number
}

/** 从本地视频截一帧作为封面。失败时返回 null，不打断视频发送。 */
export async function createVideoThumbnail(videoUri: string): Promise<VideoCover | null> {
  try {
    const result = await VideoThumbnails.getThumbnailAsync(videoUri, {
      time: 0,
      quality: 0.7,
    })
    if (!result?.uri) return null
    return {
      uri: result.uri,
      width: result.width || 0,
      height: result.height || 0,
    }
  } catch (err) {
    __DEV__ && console.warn('[video-thumb] 封面生成失败', err)
    return null
  }
}

/** 封面走和聊天文件一样的上传、分享，拿到对方也能访问的地址。 */
export async function uploadVideoCover(
  cover: VideoCover,
  options: {
    token?: string
    createShareFile: (arg: { body: Record<string, unknown> }) => { unwrap: () => Promise<any> }
    getSharedFile: (arg: { sharedId: any }) => Promise<any>
    shareBody: (fileId: string | number) => Record<string, unknown>
  }
): Promise<string | undefined> {
  try {
    const uploadResult: any = await uploadFileWithProgress({
      file: {
        uri: cover.uri,
        name: `cover_${Date.now()}.jpg`,
        type: 'image/jpeg',
      },
      token: options.token,
    })
    const fileId = uploadResult?.data?.fileId
    if (fileId == null) return undefined
    const shareResult = await options.createShareFile({ body: options.shareBody(fileId) }).unwrap()
    const sharedId = shareResult?.data?.sharedId
    if (sharedId == null) return undefined
    const fileData = await options.getSharedFile({ sharedId })
    const url = fileData?.data?.data?.url
    return url || undefined
  } catch (err) {
    __DEV__ && console.warn('[video-thumb] 封面上传失败', err)
    return undefined
  }
}
