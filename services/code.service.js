import apiSlice from './api'

export const codeApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getInviteCode: builder.mutation({
      query: () => ({
        url: `/api/im/member/orgs/inviteCode`,
        method: 'GET',
      }),
      invalidatesTags: ['User'],
    }),

    renewInviteCode: builder.mutation({
      query: () => ({
        url: '/api/im/member/orgs/renewInviteCode',
        method: 'POST',
      }),
      invalidatesTags: ['User'],
    }),
    joinOrg: builder.mutation({
      query: ({ code }) => ({
        url: '/api/im/member/orgs/join',
        method: 'POST',
        body: {
          code,
        },
      }),
      invalidatesTags: ['User'],
    }),
  }),
})

export const { useGetInviteCodeMutation, useRenewInviteCodeMutation, useJoinOrgMutation } =
  codeApiSlice
