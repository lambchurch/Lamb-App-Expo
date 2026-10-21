import useVerify from './useVerify'

import { useGetAddFriendsListQuery } from '@/services'

export default function useAddFriendsInfo() {
  const isVerify = useVerify()

  const { data, isLoading, error, isError, refetch } = useGetAddFriendsListQuery(
    { page: '1' },
    {
      skip: !isVerify, //没有验证则不发送请求
    }
  )

  return {
    addFriendsList: data,
    isVerify,
    isLoading,
    error,
    isError,
    refetch,
  }
}
