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
    getALlFriendsListByorg: builder.query({
      query: ({ orgId, q }) => ({
        url: `/api/im/member/orgs/search-members/${orgId}`,
        method: 'GET',
        params: {
          q,
        },
      }),
    }),
    processFriendsRequest: builder.mutation({
      query: ({ body }) => ({
        url: '/api/im/member/contacts/process-request',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['AddFriends', 'Friends'],
    }),
    postNewFriendsRequest: builder.mutation({
      query: ({ body }) => ({
        url: '/api/im/member/contacts/new-request',
        method: 'POST',
        body,
      }),
      invalidatesTags: [],
    }),
    blockFriend: builder.mutation({
      query: ({ body }) => ({
        url: '/api/im/member/contacts/block',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Friends'],
    }),
  }),
})

export const {
  useGetFriendsListQuery,
  useGetAddFriendsListQuery,
  useGetFriendsSearchListQuery,
  useGetALlFriendsListByorgQuery,
  usePostNewFriendsRequestMutation,
  useProcessFriendsRequestMutation,
  useBlockFriendMutation,
} = friendsApiSlice
