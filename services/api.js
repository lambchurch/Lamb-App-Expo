import { createApi, fetchBaseQuery, retry } from '@reduxjs/toolkit/query/react'
import * as Linking from 'expo-linking'
import { router } from 'expo-router'

import NavigationService from '@/navigation/NavigationService'
import { API_BASE_URL } from '@/services/app-env'
import { userLogout } from '@/store/slices/user.slice'

function redactOrgAesKey(body) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.data)) return body
  return {
    ...body,
    data: body.data.map(item =>
      item && typeof item === 'object' && 'key' in item ? { ...item, key: '[redacted]' } : item
    ),
  }
}

function logBody(args, body) {
  const url = typeof args === 'string' ? args : args?.url
  if (!String(url || '').includes('/orgs/my')) return body
  return redactOrgAesKey(body)
}

const baseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  timeout: 30000,
  prepareHeaders: (headers, { getState }) => {
    const token = getState().user.token
    if (token) headers.set('X-Token', token)
    __DEV__ && console.log('\x1b[36m', 'Headers:', headers)
    return headers
  },
})
// 拦截器
const baseQueryWithInterceptor = retry(
  async (args, api, extraOptions) => {
    // __DEV__ && console.log('')
    __DEV__ && console.log('\x1b[34m', 'Request:', new Date(), args)

    const result = await baseQuery(args, api, extraOptions)
    // __DEV__ && console.log('result', JSON.stringify(result, null, 2))
    // __DEV__ && console.log('\x1b[38;5;28m', 'Response:', new Date(), args)
    const { error, meta } = result
    if (error) {
      // __DEV__ && console.log('\x1b[31m', 'Response:', result)

      // 对mint接口做特殊处理，如果超时的话不retry
      // 因为这个接口后端那边是异步，有可能前端超时，后端已经成功了
      if (
        /\/api\/rosen\/alpha\/producer\/mint/.test(meta?.request?.url) ||
        error.status === 'TIMEOUT_ERROR'
      ) {
        retry.fail(error)
      }
    } else {
      const data = result.data

      __DEV__ && console.log('\x1b[37m', 'Response:', logBody(args, data))
      if (data?.code !== 20000) {
        __DEV__ && console.log('\x1b[33m', new Date(), data?.code, data?.msg)
        // 50018-登录过期，跳转到登录页
        if (data?.code === 50018) {
          api.dispatch(userLogout())
          const currentRouteName = NavigationService.getCurrentRoute()?.name
          __DEV__ && console.log('\x1b[33m', new Date(), 'currentRouteName', currentRouteName)
          if (currentRouteName !== 'message' && currentRouteName !== 'login') {
            router.replace('/login')
          }
        } else {
          return {
            ...result,
            error: {
              status: 'BUSINESS_ERROR',
              data: {
                code: data?.code,
                msg: data?.msg || '请求失败',
              },
            },
          }
        }
      }
    }
    __DEV__ &&
      console.log('result', {
        ...result,
        data: logBody(args, result?.data),
      })
    return result
  },
  {
    maxRetries: 2,
  }
)
const apiSlice = createApi({
  reducerPath: 'api',
  keepUnusedDataFor: 30,
  baseQuery: baseQueryWithInterceptor,
  tagTypes: [
    'User',
    'Explore',
    'Friends',
    'Message',
    'My',
    'Group',
    'GroupDetail',
    'AddFriends',
    'FriendsListSearch',
  ],
  endpoints: builder => ({}),
})

export default apiSlice
