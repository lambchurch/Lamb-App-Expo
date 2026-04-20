import apiSlice from './api'

export const groupApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getGroupList: builder.query({
      query: () => ({
        url: '/api/im/member/groups/my',
        method: 'GET',
      }),
      providesTags: ['Group'],
    }),
    getGroupDetail: builder.query({
      query: ({ groupId }) => ({
        url: `/api/im/member/groups/detail/${groupId}`,
        method: 'GET',
      }),
      providesTags: ['GroupDetail'],
    }),
    updateGroupDetail: builder.mutation({
      query: ({ body }) => ({
        url: '/api/im/member/groups/update',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['GroupDetail'],
    }),
  }),
})

export const { useGetGroupListQuery, useGetGroupDetailQuery, useUpdateGroupDetailMutation } =
  groupApiSlice
