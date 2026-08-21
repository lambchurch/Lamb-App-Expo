import apiSlice from './api'

export const messageApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    /** 获取与某个联系人的历史消息 */
    getMessages: builder.query({
      query: ({ destinationId, dtype = 'member', page = 1, size = 20 }) => ({
        url: '/api/im/member/messages',
        method: 'GET',
        params: {
          destinationId,
          dtype,
          page,
          size,
        },
      }),
      providesTags: ['Message'],
    }),
  }),
})

export const { useGetMessagesQuery } = messageApiSlice
