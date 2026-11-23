import apiSlice from './api'
import { takeOrgAesKey } from './org-aes-key'

export const userApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    login: builder.mutation({
      query: ({ body }) => ({
        url: '/api/open/member/auth',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['User', 'Explore', 'Friends', 'Message', 'My'],
    }),
    getUserInfo: builder.query({
      query: () => ({
        url: '/api/member/basic',
        method: 'GET',
      }),
      providesTags: ['User'],
    }),
    getMyOrgList: builder.query({
      // userId 不进请求，只用来按用户把第一个组织的 key 写入钥匙串
      query: () => ({
        url: '/api/im/member/orgs/my',
        method: 'GET',
      }),
      transformResponse: (response, _meta, userId) => takeOrgAesKey(userId, response),
      providesTags: ['User'],
    }),
    createUser: builder.mutation({
      query: ({ body }) => ({
        url: '/api/open/member/signup',
        method: 'POST',
        body,
      }),
      validateStatus: (response, body) => {
        return body?.code === 20000
      },
    }),
    getUsers: builder.query({
      query: ({ page }) => ({
        url: `/api/user?page=${page}`,
        method: 'GET',
      }),
      providesTags: (result, error, arg) =>
        result
          ? [
              ...result.data.users.map(({ _id }) => ({
                type: 'User',
                id: _id,
              })),
              'User',
            ]
          : ['User'],
    }),

    editUser: builder.mutation({
      query: ({ body }) => ({
        url: '/api/member/basic',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['User'],
    }),

    deleteUser: builder.mutation({
      query: ({ id }) => ({
        url: `/api/user/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['User'],
    }),
    modifyPassword: builder.mutation({
      query: ({ password, newPassword }) => ({
        url: '/api/member/modifyPass',
        method: 'POST',
        body: {
          password, //两个密码都是md5加密
          newPassword, //两个密码都是md5加密
        },
      }),
      invalidatesTags: ['User'],
    }),
  }),
})

export const {
  useLoginMutation,
  useGetUserInfoQuery,
  useGetMyOrgListQuery,
  useCreateUserMutation,
  useGetUsersQuery,
  useDeleteUserMutation,
  useEditUserMutation,
  useModifyPasswordMutation,
  useLogin1Mutation,
} = userApiSlice
