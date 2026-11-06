import 'react-native-get-random-values'
import type * as ImagePicker from 'expo-image-picker'
import { v4 as uuidv4 } from 'uuid'

import type { SharedFile } from './incomingShare'

import { uploadFileWithProgress } from '@/services/file.service'
import { addMessage, updateMessage } from '@/store/slices/messages.slice'
import {
  encodeMediaExtra,
  encodeVideoExtra,
  type DestinationType,
  type WSMessage,
} from '@/types/message'
import { prepareChatMedia } from '@/utils/compressChatMedia'
import { createVideoThumbnail, uploadVideoCover } from '@/utils/videoThumbnail'

type Kind = 'image' | 'video' | 'file'

export type ShareTarget = {
  dtype: string
  peerId: number
  name: string
  avatar: string
}

type SendDeps = {
  files: SharedFile[]
  targets: ShareTarget[]
  token: string
  currentUserId: number
  dispatch: (action: any) => any
  sendMessage: (payload: any) => void
  createShareFile: (arg: { body: Record<string, unknown> }) => { unwrap: () => Promise<any> }
  getSharedFile: (arg: { sharedId: string }) => Promise<{ data?: { data?: any } }>
}

const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif']
const VIDEO_EXT = ['mp4', 'mov', 'm4v', 'webm']

function fileUri(uri: string) {
  if (!uri || uri.includes('://')) return uri
  return `file://${uri}`
}

function kindOf(file: SharedFile): Kind {
  const mime = file.mime.toLowerCase()
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  const ext = file.name.split('.').pop()?.toLowerCase() || ''
  if (IMAGE_EXT.includes(ext)) return 'image'
  if (VIDEO_EXT.includes(ext)) return 'video'
  return 'file'
}

async function prepareMedia(file: SharedFile, kind: 'image' | 'video') {
  const asset = {
    uri: fileUri(file.uri),
    mimeType: file.mime,
    fileName: file.name,
    fileSize: file.size,
    width: 0,
    height: 0,
    type: kind,
  } as ImagePicker.ImagePickerAsset
  return prepareChatMedia(asset)
}

export async function sendSharedFiles({
  files,
  targets,
  token,
  currentUserId,
  dispatch,
  sendMessage,
  createShareFile,
  getSharedFile,
}: SendDeps) {
  let failed = 0
  for (const target of targets) {
    const dtype: DestinationType = target.dtype === 'group' ? 'group' : 'member'
    const destination = Number(target.peerId)
    for (const file of files) {
      const id = uuidv4()
      const kind = kindOf(file)
      const uri = fileUri(file.uri)
      const patchBase = { id, dtype, destination, source: currentUserId }
      try {
        if (kind === 'file') {
          const placeholder: WSMessage = {
            id,
            createdAt: Math.floor(Date.now() / 1000),
            destination,
            source: currentUserId,
            dtype,
            ctype: 'file',
            file: { hash: '', name: file.name, size: file.size, url: uri },
            uploadStatus: 'uploading',
            uploadProgress: 0,
          }
          await dispatch(
            addMessage({
              ...placeholder,
              currentUserId,
              name: target.name,
              avatar: target.avatar,
            })
          )
          await sendFile({
            id,
            file,
            uri,
            dtype,
            destination,
            currentUserId,
            token,
            dispatch,
            sendMessage,
            createShareFile,
            getSharedFile,
          })
        } else {
          await sendMedia({
            id,
            file,
            kind,
            uri,
            dtype,
            destination,
            currentUserId,
            token,
            target,
            dispatch,
            sendMessage,
            createShareFile,
            getSharedFile,
          })
        }
      } catch (err) {
        failed += 1
        __DEV__ && console.warn('[share] 发送失败', err)
        dispatch(updateMessage({ ...patchBase, patch: { uploadStatus: 'failed' } }))
      }
    }
  }
  return { failed }
}

async function shareUploadedFile(
  fileId: string | number,
  dtype: DestinationType,
  destination: number,
  createShareFile: SendDeps['createShareFile'],
  getSharedFile: SendDeps['getSharedFile']
) {
  const body =
    dtype === 'group' ? { fileId, groupId: destination } : { fileId, receiverId: destination }
  const shareResult = await createShareFile({ body }).unwrap()
  const sharedId = shareResult?.data?.sharedId
  const fileDataResult = await getSharedFile({ sharedId })
  const fileData = fileDataResult.data?.data
  if (!fileData?.url) throw new Error('shared file missing')
  return fileData
}

async function sendFile({
  id,
  file,
  uri,
  dtype,
  destination,
  currentUserId,
  token,
  dispatch,
  sendMessage,
  createShareFile,
  getSharedFile,
}: {
  id: string
  file: SharedFile
  uri: string
  dtype: DestinationType
  destination: number
  currentUserId: number
  token: string
  dispatch: SendDeps['dispatch']
  sendMessage: SendDeps['sendMessage']
  createShareFile: SendDeps['createShareFile']
  getSharedFile: SendDeps['getSharedFile']
}) {
  const patchBase = { id, dtype, destination, source: currentUserId }
  let lastProgress = -1
  const uploadResult: any = await uploadFileWithProgress({
    file: { uri, name: file.name, type: file.mime || 'application/octet-stream' },
    token,
    onProgress: (progress: number) => {
      const rounded = Math.round(progress / 5) * 5
      if (rounded === lastProgress) return
      lastProgress = rounded
      dispatch(updateMessage({ ...patchBase, patch: { uploadProgress: rounded } }))
    },
  })
  dispatch(updateMessage({ ...patchBase, patch: { uploadProgress: 92 } }))
  const fileData = await shareUploadedFile(
    uploadResult.data.fileId,
    dtype,
    destination,
    createShareFile,
    getSharedFile
  )
  const filePayload = {
    hash: String(uploadResult.data.fileId),
    name: file.name || fileData.name,
    size: file.size || fileData.size || 0,
    url: fileData.url as string,
    fileId: uploadResult.data.fileId,
  }
  dispatch(
    updateMessage({
      ...patchBase,
      patch: { uploadStatus: 'done', uploadProgress: 100, file: filePayload },
    })
  )
  sendMessage({
    id,
    destination,
    source: currentUserId,
    dtype,
    ctype: 'file',
    file: filePayload,
  })
}

async function sendMedia({
  id,
  file,
  kind,
  uri,
  dtype,
  destination,
  currentUserId,
  token,
  target,
  dispatch,
  sendMessage,
  createShareFile,
  getSharedFile,
}: {
  id: string
  file: SharedFile
  kind: 'image' | 'video'
  uri: string
  dtype: DestinationType
  destination: number
  currentUserId: number
  token: string
  target: ShareTarget
  dispatch: SendDeps['dispatch']
  sendMessage: SendDeps['sendMessage']
  createShareFile: SendDeps['createShareFile']
  getSharedFile: SendDeps['getSharedFile']
}) {
  const name = file.name || `${kind}_${Date.now()}`
  const mediaType = name.split('.').pop()
  const placeholder: WSMessage = {
    id,
    createdAt: Math.floor(Date.now() / 1000),
    destination,
    source: currentUserId,
    dtype,
    ctype: 'media',
    media: { thumbnail: uri, hd: uri, original: uri, type: kind, mediaType },
    uploadStatus: 'uploading',
    uploadProgress: 0,
  }
  await dispatch(
    addMessage({ ...placeholder, currentUserId, name: target.name, avatar: target.avatar })
  )

  const [prepared, cover] = await Promise.all([
    prepareMedia(file, kind),
    kind === 'video' ? createVideoThumbnail(uri) : Promise.resolve(null),
  ])
  const uploadName = prepared.name
  const preparedType = uploadName.split('.').pop() || mediaType
  const coverSize = {
    width: cover?.width || prepared.width,
    height: cover?.height || prepared.height,
  }
  const localExtra =
    kind === 'image'
      ? encodeMediaExtra(prepared.width, prepared.height)
      : encodeVideoExtra(coverSize.width, coverSize.height, cover?.uri)
  const patchBase = { id, dtype, destination, source: currentUserId }
  dispatch(
    updateMessage({
      ...patchBase,
      patch: {
        extra: localExtra,
        media: {
          thumbnail: prepared.uri,
          hd: prepared.uri,
          original: prepared.uri,
          type: kind,
          mediaType: preparedType,
        },
      },
    })
  )

  const coverUpload =
    kind === 'video' && cover
      ? uploadVideoCover(cover, {
          token,
          createShareFile,
          getSharedFile,
          shareBody: fileId =>
            dtype === 'group'
              ? { fileId, groupId: destination }
              : { fileId, receiverId: destination },
        })
      : Promise.resolve(undefined)

  let lastProgress = -1
  const uploadResult: any = await uploadFileWithProgress({
    file: { uri: prepared.uri, name: uploadName, type: prepared.mimeType },
    token,
    onProgress: (progress: number) => {
      const rounded = Math.round(progress / 5) * 5
      if (rounded === lastProgress) return
      lastProgress = rounded
      dispatch(updateMessage({ ...patchBase, patch: { uploadProgress: rounded } }))
    },
  })
  dispatch(updateMessage({ ...patchBase, patch: { uploadProgress: 92 } }))
  const fileData = await shareUploadedFile(
    uploadResult.data.fileId,
    dtype,
    destination,
    createShareFile,
    getSharedFile
  )
  const fileUrl: string = fileData.url
  const nextType = fileData.name?.split('.').pop() || preparedType
  const coverUrl = await coverUpload
  const extra =
    kind === 'image'
      ? encodeMediaExtra(prepared.width, prepared.height)
      : encodeVideoExtra(coverSize.width, coverSize.height, coverUrl)
  const shownExtra =
    kind === 'video'
      ? encodeVideoExtra(coverSize.width, coverSize.height, coverUrl || cover?.uri)
      : extra
  const media = {
    thumbnail: fileUrl,
    hd: fileUrl,
    original: fileUrl,
    type: kind,
    mediaType: nextType,
  }
  dispatch(
    updateMessage({
      ...patchBase,
      patch: { uploadStatus: 'done', uploadProgress: 100, extra: shownExtra, media },
    })
  )
  sendMessage({
    id,
    destination,
    source: currentUserId,
    dtype,
    ctype: 'media',
    extra,
    media,
  })
}
