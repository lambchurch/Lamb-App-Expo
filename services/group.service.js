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
  }),
})

export const { useGetGroupListQuery } = groupApiSlice
