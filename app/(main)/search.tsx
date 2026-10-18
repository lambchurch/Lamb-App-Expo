import { FlashList } from '@shopify/flash-list'
import { Link, Stack, useRouter } from 'expo-router'
import { useState, useMemo } from 'react'
import { Image } from 'expo-image'
import { View, Text, Pressable, TextInput, TouchableOpacity } from 'react-native'

import { EmptySearchList, Icons } from '@/components'
import { useDebounce } from '@/hooks'
import { useGetFriendsListQuery } from '@/services'
import { screenOptionsHasTitleBack } from '@/utils'

export default function SerachScreen() {
  //? Props

  //? States
  const [search, setSearch] = useState('')
  const router = useRouter()

  //? Assets
  const debouncedSearch = useDebounce(search, 1200)
  const { data, isLoading, error, isError, isSuccess } = useGetFriendsListQuery(undefined, {
    skip: !debouncedSearch || search !== debouncedSearch, //没有验证则不发送请求
  })
  const filteredFriends = useMemo(() => {
    if (!data?.data || !Array.isArray(data.data) || !debouncedSearch) {
      return []
    }
    const data2 = data.data.filter(friend => {
      const searchLower = debouncedSearch.toLowerCase()
      const name = (friend.contactee.displayName || friend.contactee.nickname || '').toLowerCase()
      // const description = (friend.description || '').toLowerCase()
      return name.includes(searchLower)
      // return name.includes(searchLower) || description.includes(searchLower)
    })
    return data2
  }, [data, debouncedSearch])

  //? Handlers
  const handleChange = value => {
    setSearch(value)
  }

  const handleRemoveSearch = () => {
    setSearch('')
  }
  const goTodetails = (index: number) => {
    router.push(`/friendDetail/${index}`)
  }

  //? Render(s)
  return (
    <>
      <Stack.Screen
        options={{
          title: '搜索',
          ...screenOptionsHasTitleBack,
        }}
      />
      <View className="flex flex-col h-full py-3 px-4 bg-white gap-y-3">
        <View className="flex flex-row items-center rounded-md bg-zinc-200/80">
          <View className="p-2">
            <Icons.EvilIcons name="search" size={24} color="#1F2937" />
          </View>
          <TextInput
            className="flex-grow p-1 text-left bg-transparent outline-none input focus:border-none"
            type="text"
            value={search}
            onChangeText={handleChange}
          />
          <Pressable type="button" className="p-2" onPress={handleRemoveSearch}>
            <Icons.AntDesign name="close" size={14} className="icon text-gray-500" />
          </Pressable>
        </View>
        <View style={{ flex: 1 }}>
          <FlashList
            data={filteredFriends}
            renderItem={({ item, index }) => {
              return (
                <TouchableOpacity
                  className="flex flex-row px-4 items-center bg-white"
                  onPress={() => goTodetails(item.contactee.id)}
                >
                  <Image
                    className="rounded-lg my-2"
                    style={{ width: 36, height: 36 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={item.contactee.avatar || `search-${item.contactee.id}`}
                    source={
                      item.contactee.avatar
                        ? { uri: item.contactee.avatar, width: 72, height: 72 }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="flex-1 h-12 flex-row items-center ml-4 border-b border-[#000]/5">
                    <Text className="text-base">
                      {item.contactee.displayName || item.contactee.nickname || '未知好友'}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            }}
            estimatedItemSize={50}
          />
        </View>
      </View>
    </>
  )
}
