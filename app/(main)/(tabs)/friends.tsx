import { FlashList } from '@shopify/flash-list'
import { Stack, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Image, TouchableOpacity, View, Text, SectionList } from 'react-native'

import { LoginBtn, ShowWrapper, Search } from '@/components'
import { useVerify, useAppDispatch } from '@/hooks'
import { useGetFriendsListQuery, useLazyGetFriendsListQuery } from '@/services'
import { setFriendsList } from '@/store'
import { screenOptionsHasTitle } from '@/utils'

export default function FriendsScreen() {
  const router = useRouter()
  const dispatch = useAppDispatch()
  // const isVerify = useVerify()
  const [isVerify, setIsVerify] = useState(true)
  // const { data, isLoading, error, isError, isSuccess } = useGetFriendsListQuery(undefined, {
  //   skip: isVerify,//没有验证则不发送请求
  // })
  const [fetchFriendsList, { data, isLoading, error, isError, isSuccess }] =
    useLazyGetFriendsListQuery()
  useEffect(() => {
    console.log('friends12', data)
    if (isSuccess) {
      dispatch(setFriendsList(data.data))
      console.log('friends', data)
    }
  })
  const handleFetch = () => {
    // 手动触发请求
    fetchFriendsList()
  }
  const listData = [
    { type: 'header', title: '我的群组' },
    { type: 'item', title: '小组群' },
    { type: 'item', title: '小组群' },
    { type: 'header', title: 'A' },
    { type: 'item', title: 'A特仑苏之名' },
    { type: 'item', title: 'A维他奶' },
    { type: 'header', title: 'B' },
    { type: 'item', title: 'B特仑苏之名' },
    { type: 'item', title: 'B维他奶' },
    { type: 'header', title: 'C' },
    { type: 'item', title: 'C特仑苏之名' },
    { type: 'item', title: 'C维他奶' },
    { type: 'item', title: 'C特仑苏之名' },
    { type: 'item', title: 'C维他奶' },
    { type: 'header', title: 'D' },
    { type: 'item', title: 'D特仑苏之名' },
    { type: 'item', title: 'D维他奶' },
    { type: 'item', title: 'D特仑苏之名' },
    { type: 'item', title: 'D维他奶' },
  ]
  const stickyHeaderIndices = useMemo(() => {
    return listData
      .map((item, index) => (item.type === 'header' ? index : null))
      .filter((index): index is number => index !== null)
  }, [listData])

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '好友',
        }}
      />

      {/* <Text onPress={() => handleFetch()}>好友</Text> */}
      {/* <ShowWrapper
        error={error}
        isError={isError}
        refetch={refetch}
        isFetching={isFetching}
        isSuccess={isSuccess}
        type="detail"
      /> */}
      <View className="flex flex-row px-4 bg-white">
        <View className="w-11/12">
          <Search className="flex-1" />
        </View>

        <Image
          source={require('@/assets/icons/userAdd.png')} // 静态资源路径
          style={{ width: 28, height: 28 }}
          className="inline-block ml-2"
        />
      </View>
      <View className="flex flex-row px-4 py-2 pt-4  bg-white items-center justify-between">
        <View className="flex-row items-center">
          <Image
            className="rounded-sm"
            style={{ width: 36, height: 36 }}
            source={require('@/assets/images/friends.png')}
          />
          <Text className="ml-4">新的朋友</Text>
        </View>
        <View
          className="rounded-full bg-[#1677FF] items-center justify-center"
          style={{ width: 18, height: 18 }}
        >
          <Text className="text-white">1</Text>
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <FlashList
          data={listData}
          renderItem={({ item }) => {
            if (item.type === 'header') {
              return (
                <View className="text-[#737373] bg-[#fafbfc] px-4 py-2 text-xs">
                  <Text>{item.title}</Text>
                </View>
              )
            }
            return (
              <View className="flex flex-row px-4 items-center  bg-white">
                <Image
                  className="rounded-sm my-2"
                  style={{ width: 36, height: 36 }}
                  source={require('@/assets/images/friends.png')}
                />
                <View className="w-10/12 h-12 flex-row items-center ml-4 border-b border-[#000]/5">
                  <Text>{item.title}</Text>
                </View>
              </View>
            )
          }}
          stickyHeaderIndices={stickyHeaderIndices} // 分组头的索引
          estimatedItemSize={50}
        />
      </View>
    </>
  )
}
