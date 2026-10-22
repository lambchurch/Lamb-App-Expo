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

const UUID_FILE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[^.]+)?$/i

function isGeneratedFileName(name) {
  return !name || UUID_FILE_RE.test(name)
}

function fileExtFrom(name = '') {
  const ext = String(name).split('.').pop()
  if (!ext || ext === name) return ''
  return ext
}

/** iOS asCopy 会把文件拷成 UUID 名，尽量找回原始文件名再上传 */
export function resolvePickedFileName(asset) {
  const candidates = [asset?.name, asset?.fileName]
  console.log('candidates', candidates, 'asset', asset)
  for (const raw of candidates) {
    const name = decodeURIComponent(String(raw || '').split(/[/\\]/).pop() || '')
    if (name && !isGeneratedFileName(name)) return name
  }
  const fromUri = decodeURIComponent(
    String(asset?.uri || '')
      .split('?')[0]
      .split(/[/\\]/)
      .pop() || ''
  )
  if (fromUri && !isGeneratedFileName(fromUri)) return fromUri
  const ext = fileExtFrom(fromUri) || fileExtFrom(asset?.name) || fileExtFrom(asset?.fileName)
  return ext ? `文件.${ext}` : '文件'
}

function getChatFilesDir() {
  return `${FileSystem.cacheDirectory}chat-files/`
}

export function getLocalChatFilePath({ fileId, fileName }) {
  const id = fileId || 'file'
  return `${getChatFilesDir()}${id}_${sanitizeFileName(fileName)}`
}

export function resolveFileDownloadId({ fileId, hash, url } = {}) {
  // 接收方必须用 url 里的 download id（分享文件），hash 是上传者的原始 fileId，对方没权限
  const fromUrl = String(url || '').match(/\/files\/download\/([^/?#]+)/i)?.[1]
  if (fromUrl) return String(fromUrl)
  if (fileId) return String(fileId)
  if (hash) return String(hash)
  return ''
}

function toAbsoluteDownloadUrl(url, id) {
  const baseUrl = (process.env.EXPO_PUBLIC_BASE_URL || '').replace(/\/$/, '')
  if (url && /\/files\/download\//i.test(url)) {
    if (/^https?:\/\//i.test(url)) return url
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`
  }
  if (id) return `${baseUrl}/api/im/member/files/download/${id}`
  if (!url) return ''
  return /^https?:\/\//i.test(url) ? url : `${baseUrl}${url}`
}

function authHeaders(token) {
  return token ? { 'X-Token': String(token) } : {}
}

function needsApiToken(url) {
  return /\/api\/im\/member\/files\//i.test(url || '')
}

async function downloadToFile(url, dest, token) {
  return FileSystem.downloadAsync(url, dest, {
    headers: needsApiToken(url) ? authHeaders(token) : {},
  })
}

async function readJsonIfAny(dest, mime, size) {
  const looksJson = String(mime || '').includes('json') || size < 2048
  if (!looksJson) return null
  const text = await FileSystem.readAsStringAsync(dest).catch(() => '')
  const trimmed = text.trim()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null
  try {
    return JSON.parse(trimmed)
  } catch {
    return null
  }
}

function jsonDownloadError(payload) {
  if (!payload) return ''
  if (payload.code === 50018 || /login/i.test(String(payload.msg || ''))) {
    return '登录已过期，无法下载文件'
  }
  return payload.msg || payload.message || `服务器未返回文件 (${payload.code ?? ''})`
}

/**
 * 走 /api/im/member/files/download/{fileId} 落到本地缓存。
 * 接口有时先返回 JSON（含真实 url），再跳到 OSS，不能当二进制解析失败就结束。
 */
export async function downloadFileToCache({ fileId, fileName, token, url, hash, onProgress }) {
  const id = resolveFileDownloadId({ fileId, hash, url })
  let downloadUrl = toAbsoluteDownloadUrl(url, id)
  if (!downloadUrl) {
    throw new Error('缺少文件 ID，无法下载')
  }
  if (!FileSystem.cacheDirectory) {
    throw new Error('本地缓存不可用')
  }

  const dir = getChatFilesDir()
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined)

  const dest = getLocalChatFilePath({ fileId: id || 'file', fileName })
  const existing = await FileSystem.getInfoAsync(dest)
  if (existing.exists && 'size' in existing && (existing.size ?? 0) > 2048) {
    onProgress?.(100)
    return dest
  }

  onProgress?.(10)
  let result = await downloadToFile(downloadUrl, dest, token)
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
  const payload = await readJsonIfAny(dest, mime, size)
  if (payload) {
    __DEV__ && console.warn('[download] 接口返回 JSON:', payload, 'url=', downloadUrl)
    const nestedUrl = payload?.data?.url || payload?.url
    if (payload?.code === 20000 && nestedUrl && nestedUrl !== downloadUrl) {
      await FileSystem.deleteAsync(dest, { idempotent: true })
      onProgress?.(40)
      result = await downloadToFile(nestedUrl, dest, token)
      if (!result || result.status < 200 || result.status >= 300) {
        await FileSystem.deleteAsync(dest, { idempotent: true })
        throw new Error(`文件下载失败 (${result?.status ?? 'unknown'})`)
      }
      const nestedMime =
        result.mimeType || result.headers?.['Content-Type'] || result.headers?.['content-type'] || ''
      const nestedInfo = await FileSystem.getInfoAsync(dest)
      const nestedSize = nestedInfo.exists && 'size' in nestedInfo ? (nestedInfo.size ?? 0) : 0
      const nestedJson = await readJsonIfAny(dest, nestedMime, nestedSize)
      if (nestedJson) {
        await FileSystem.deleteAsync(dest, { idempotent: true })
        throw new Error(jsonDownloadError(nestedJson) || '服务器未返回文件')
      }
    } else {
      await FileSystem.deleteAsync(dest, { idempotent: true })
      throw new Error(jsonDownloadError(payload) || '服务器未返回文件')
    }
  }

  onProgress?.(100)
  return result.uri
}
