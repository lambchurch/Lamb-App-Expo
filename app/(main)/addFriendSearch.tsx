import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import { Link, Stack, useRouter } from 'expo-router'
import { useState, useMemo } from 'react'
import {
  View,
  Text,
  Pressable,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native'

import { EmptySearchList, Icons, PageLoading } from '@/components'
import { useDebounce, useUserInfo } from '@/hooks'
import { useGetALlFriendsListByorgQuery } from '@/services'
import { screenOptionsHasTitle } from '@/utils'

export default function SerachScreen() {
  //? Props

  //? States
  const [search, setSearch] = useState('')
  const { fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, 1.6)
  const inputFont = Math.round(16 * scale)

  const router = useRouter()

  const debouncedSearch = useDebounce(search, 1200)
  const { data, isLoading, error, isError, isSuccess } = useGetALlFriendsListByorgQuery(
    { q: debouncedSearch, orgId: 1 },
    {
      skip: !debouncedSearch, //没有验证则不发送请求
    }
  )
  const { userInfo } = useUserInfo()
  const currentUserId = userInfo?.userId

  const filteredData = useMemo(() => {
    if (!data?.data || !Array.isArray(data.data)) return []
    return data.data.filter(item => item.id !== currentUserId)
  }, [data, currentUserId])

  const handleChange = value => {
    setSearch(value)
  }

  const handleRemoveSearch = () => {
    setSearch('')
  }
  const friendsBack = () => {
    router.back()
  }
  const goToFriendsAdd = item => {
    router.push({
      pathname: `/addFriendDetail/friendRequest/${item.id}`,
      params: {
        displayName: item.displayName,
        avatar: item.avatar,
      },
    })
  }

  //? Render(s)
  return (
    <>
      <Stack.Screen
        options={{
          title: '添加好友',
          ...screenOptionsHasTitle,
        }}
      />
      <View className="flex flex-col h-full py-3 px-4 bg-white gap-y-3">
        <View className="flex flex-row items-center justify-between">
          <View className="flex flex-1 flex-row items-center rounded-md bg-zinc-200/80">
            <View className="p-2">
              <Icons.EvilIcons name="search" size={Math.round(24 * scale)} color="#1F2937" />
            </View>
            <TextInput
              className="flex-grow bg-transparent text-left"
              allowFontScaling={false}
              placeholder="用户名称"
              placeholderTextColor="#9CA3AF"
              value={search}
              onChangeText={handleChange}
              style={{
                fontSize: inputFont,
                lineHeight: Math.round(22 * scale),
                minHeight: Math.round(40 * scale),
                paddingVertical: Math.round(8 * scale),
              }}
            />
            <Pressable type="button" className="p-2" onPress={handleRemoveSearch}>
              <Icons.AntDesign name="close" size={14} className="icon text-gray-500" />
            </Pressable>
          </View>
          <Pressable type="button" className="pl-3" onPress={friendsBack}>
            <Text className="text-base text-[#1677FF]">取消</Text>
          </Pressable>
        </View>

        <View style={{ flex: 1 }}>
          {isLoading ? (
            <PageLoading />
          ) : (
            <FlashList
              data={filteredData}
              renderItem={({ item, index }) => {
                return (
                  <View className="flex flex-row  items-center bg-white">
                    <Image
                      className="rounded-lg my-2"
                      style={{ width: 36, height: 36 }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      recyclingKey={item.avatar || `add-${item.id}`}
                      source={
                        item?.avatar
                          ? { uri: item.avatar, width: 72, height: 72 }
                          : require('@/assets/images/friends.png')
                      }
                    />
                    <View className="ml-4 min-h-[48px] flex-1 flex-row items-center border-b border-[#000]/5">
                      <Text className="text-base">
                        {item.displayName || item.nickname || '未知好友'}
                      </Text>
                    </View>
                    <View className="w-6 h-6 bg-[#1677FF] justify-center items-center rounded-lg">
                      <TouchableOpacity onPress={() => goToFriendsAdd(item)}>
                        <Icons.Ionicons name="add-sharp" size={24} className="icon text-[#fff]" />
                      </TouchableOpacity>
                    </View>
                  </View>
                )
              }}
              estimatedItemSize={50}
            />
          )}
          {isSuccess && filteredData.length === 0 && <EmptySearchList />}
        </View>
      </View>
    </>
  )
}
