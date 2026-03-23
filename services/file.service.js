import apiSlice from './api'

export const fileApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    uploadFile: builder.mutation({
      query: ({ body }) => ({
        url: '/api/member/attachment/upload',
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
  }),
})

export const { useUploadFileMutation, useUploadAvatarMutation } = fileApiSlice
