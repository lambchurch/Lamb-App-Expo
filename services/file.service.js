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
