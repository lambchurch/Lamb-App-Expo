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
    getFriendsSearchList: builder.query({
      query: ({ keyword }) => ({
        url: `/api/im/member/contacts/search/${keyword}`,
        method: 'GET',
      }),
      providesTags: ['FriendsListSearch'],
    }),
    postNewFriendsRequest: builder.mutation({
      query: ({ body }) => ({
        url: '/api/im/member/contacts/new-request',
        method: 'POST',
        body,
      }),
      invalidatesTags: [],
    }),
  }),
})

export const {
  useGetFriendsListQuery,
  useGetAddFriendsListQuery,
  useGetFriendsSearchListQuery,
  usePostNewFriendsRequestMutation,
} = friendsApiSlice
