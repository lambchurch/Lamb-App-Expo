import apiSlice from './api'

export const messageApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    /** 获取客户端保存的最新消息 id 之后的历史消息 */
    getMessageHistory: builder.query({
      query: ({
        fromId,
        count,
      }: {
        fromId?: string | number
        count?: number
        resumeKey?: number
      }) => ({
        url: '/api/im/member/message/history',
        method: 'GET',
        params: {
          fromId: fromId ?? 0,
          ...(count != null ? { count } : {}),
        },
      }),
      providesTags: ['Message'],
    }),
  }),
})

export const { useGetMessageHistoryQuery } = messageApiSlice
