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
    getAddFriendsList: builder.query({
      query: ({ page }) => ({
        url: `/api/im/member/contacts/requests/${page}`,
        method: 'GET',
      }),
      providesTags: ['AddFriends'],
    }),
  }),
})

export const { useGetFriendsListQuery, useGetAddFriendsListQuery } = friendsApiSlice
