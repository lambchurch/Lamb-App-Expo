import { createApi, fetchBaseQuery, retry } from '@reduxjs/toolkit/query/react'
import { router, Stack, useNavigation, usePathname } from 'expo-router'

const baseQuery = fetchBaseQuery({
  baseUrl: process.env.EXPO_PUBLIC_BASE_URL,
  timeout: 30000,
  prepareHeaders: (headers, { getState }) => {
    const token = getState().user.token
    if (token) headers.set('authorization', token)
    return headers
    // const userInfo = getState().authUser.userInfo
    // if (userInfo && userInfo.xtoken) {
    //   headers.set('X-Token', userInfo.xtoken)
    // }
    // __DEV__ && console.log('\x1b[36m', 'Headers:', headers)
    // return headers
  },
})
// fetchBaseQuery({
//   baseUrl: process.env.EXPO_PUBLIC_BASE_URL,
//   prepareHeaders: (headers, { getState }) => {
//     const token = getState().user.token
//     if (token) headers.set('authorization', token)
//     return headers
//   },
// }),
// 拦截器
const baseQueryWithInterceptor = retry(
  async (args, api, extraOptions) => {
    // __DEV__ && console.log('')
    // __DEV__ && console.log('\x1b[34m', 'Request:', new Date(), args)

    const result = await baseQuery(args, api, extraOptions)
    // __DEV__ && console.log('')
    // __DEV__ && console.log('\x1b[38;5;28m', 'Response:', new Date(), args)
    const { error, meta } = result
    if (error) {
      __DEV__ && console.log('\x1b[31m', 'Response:', result)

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

      // __DEV__ && console.log('\x1b[37m', 'Response:', data)
      // if (data?.code !== 20000) {
      //   __DEV__ && console.log('\x1b[33m', new Date(), data?.code, data?.msg)
      //   // 50018-登录过期，跳转到登录页
      //   // if (data?.code === 50018) {
      //   //   const state = NavigationService.getRootState()
      //   //   // 通过route name判断是否已经跳转
      //   //   // 防止多次跳转
      //   //   if (state?.routes[0].name !== 'Login') {
      //   //router.replace('Login')
      //   //   }
      //   // }
      // }
      if (data?.code == 401) {
        router.replace('/login')
      }
    }
    __DEV__ && console.log('result', result)
    return result
  },
  {
    maxRetries: 5,
  }
)
const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithInterceptor,
  tagTypes: ['User', 'Review', 'Details', 'Order', 'Product', 'Category', 'Slider', 'Banner'],
  endpoints: builder => ({}),
})

export default apiSlice
