import apiSlice from './api'

export const friendsApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getFriendsList: builder.query({
      query: () => ({
        url: '/api/im/member/contacts/all',
        method: 'GET',
      }),
      providesTags: ['Friends'],
    }),
  }),
})

export const { useGetFriendsListQuery, useLazyGetFriendsListQuery } = friendsApiSlice
