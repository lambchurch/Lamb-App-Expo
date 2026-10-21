import * as FileSystem from 'expo-file-system/legacy'

import apiSlice from './api'

export const fileApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    uploadFile: builder.mutation({
      query: ({ body }) => ({
        url: '/api/im/member/files/upload',
        method: 'POST',
        body,
      }),
    }),
    uploadAvatar: builder.mutation({
      query: ({ body }) => ({
        url: '/api/member/avatar',
        method: 'POST',
        body,
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }),
    }),
    createShareFile: builder.mutation({
      query: ({ body }) => ({
        url: '/api/im/member/files/share/new',
        method: 'POST',
        body,
      }),
    }),
    getSharedFile: builder.mutation({
      query: ({ sharedId }) => ({
        url: `/api/im/member/files/get/${sharedId}`,
        method: 'GET',
      }),
    }),
  }),
})

export const {
  useUploadFileMutation,
  useUploadAvatarMutation,
  useCreateShareFileMutation,
  useGetSharedFileMutation,
} = fileApiSlice

/** 使用 XHR 上传，便于回调进度（0-90，剩余留给分享接口） */
export function uploadFileWithProgress({ file, token, onProgress }) {
  const baseUrl = (process.env.EXPO_PUBLIC_BASE_URL || '').replace(/\/$/, '')
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${baseUrl}/api/im/member/files/upload`)
    if (token) xhr.setRequestHeader('X-Token', token)
    xhr.timeout = 180000

    xhr.upload.onprogress = e => {
      if (!e.lengthComputable) return
      onProgress?.(Math.round((e.loaded / e.total) * 90))
    }

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText)
        if (data?.code === 20000) {
          resolve(data)
          return
        }
        reject(data)
      } catch (err) {
        reject(err)
      }
    }
    xhr.onerror = () => reject(new Error('upload network error'))
    xhr.ontimeout = () => reject(new Error('upload timeout'))

    const formData = new FormData()
    formData.append('file', file)
    xhr.send(formData)
  })
}

/** 头像上传走 XHR，避免 fetch 在新架构下报 Unsupported FormDataPart */
export function uploadAvatarWithXHR({ file, token }) {
  const baseUrl = (process.env.EXPO_PUBLIC_BASE_URL || '').replace(/\/$/, '')
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${baseUrl}/api/member/avatar`)
    if (token) xhr.setRequestHeader('X-Token', token)
    xhr.timeout = 60000

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText)
        if (data?.code === 20000) {
          resolve(data)
          return
        }
        reject(data)
      } catch (err) {
        reject(err)
      }
    }
    xhr.onerror = () => reject(new Error('upload network error'))
    xhr.ontimeout = () => reject(new Error('upload timeout'))

    const formData = new FormData()
    formData.append('file', {
      uri: file.uri,
      name: file.name || 'avatar.jpg',
      type: file.type || 'image/jpeg',
    })
    xhr.send(formData)
  })
}

function sanitizeFileName(name) {
  return String(name || 'file').replace(/[/\\?%*:|"<>]/g, '_')
}

function getChatFilesDir() {
  return `${FileSystem.cacheDirectory}chat-files/`
}

export function getLocalChatFilePath({ fileId, fileName }) {
  const id = fileId || 'file'
  return `${getChatFilesDir()}${id}_${sanitizeFileName(fileName)}`
}

export function resolveFileDownloadId({ fileId, hash, url } = {}) {
  if (fileId) return String(fileId)
  if (hash) return String(hash)
  const matched = String(url || '').match(/\/files\/download\/([^/?#]+)/i)
  return matched?.[1] || ''
}

/**
 * 走 /api/im/member/files/download/{fileId} 落到本地缓存。
 * 不要用 RTK downloadFile mutation：那个接口返回的是二进制，不能当 JSON 解析。
 */
export async function downloadFileToCache({ fileId, fileName, token, url, onProgress }) {
  const id = resolveFileDownloadId({ fileId, url })
  if (!id && !url) {
    throw new Error('缺少文件 ID，无法下载')
  }
  if (!FileSystem.cacheDirectory) {
    throw new Error('本地缓存不可用')
  }

  const baseUrl = (process.env.EXPO_PUBLIC_BASE_URL || '').replace(/\/$/, '')
  const downloadUrl = id
    ? `${baseUrl}/api/im/member/files/download/${id}`
    : /^https?:\/\//i.test(url || '')
      ? url
      : `${baseUrl}${url}`

  const dir = getChatFilesDir()
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined)

  const dest = getLocalChatFilePath({ fileId: id || 'file', fileName })
  const existing = await FileSystem.getInfoAsync(dest)
  if (existing.exists && 'size' in existing && (existing.size ?? 0) > 0) {
    onProgress?.(100)
    return dest
  }

  const resumable = FileSystem.createDownloadResumable(
    downloadUrl,
    dest,
    { headers: token ? { 'X-Token': token } : {} },
    progress => {
      if (!progress.totalBytesExpectedToWrite) return
      const pct = Math.round((progress.totalBytesWritten / progress.totalBytesExpectedToWrite) * 100)
      onProgress?.(pct)
    }
  )

  const result = await resumable.downloadAsync()
  if (!result || result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(dest, { idempotent: true })
    if (result?.status === 401 || result?.status === 403) {
      throw new Error('登录已过期，无法下载文件')
    }
    throw new Error(`文件下载失败 (${result?.status ?? 'unknown'})`)
  }

  const mime = result.mimeType || result.headers?.['Content-Type'] || result.headers?.['content-type'] || ''
  const info = await FileSystem.getInfoAsync(dest)
  const size = info.exists && 'size' in info ? (info.size ?? 0) : 0
  if (mime.includes('json') || size < 128) {
    const head = await FileSystem.readAsStringAsync(dest, { length: 160 }).catch(() => '')
    if (head.trim().startsWith('{')) {
      await FileSystem.deleteAsync(dest, { idempotent: true })
      if (head.includes('50018') || /login/i.test(head)) {
        throw new Error('登录已过期，无法下载文件')
      }
      throw new Error('服务器未返回文件')
    }
  }

  onProgress?.(100)
  return result.uri
}
