import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import { Stack, useRouter } from 'expo-router'
import { useState, useMemo } from 'react'
import {
  View,
  Text,
  Pressable,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native'

import { EmptySearchList, Icons } from '@/components'
import { useDebounce, useUserInfo } from '@/hooks'
import { useGetFriendsListQuery, useGetGroupListQuery } from '@/services'
import { screenOptionsHasTitleBack } from '@/utils'
import { friendParty } from '@/utils/friendParty'

type SearchRow =
  { type: 'header'; title: string } | { type: 'friend'; data: any } | { type: 'group'; data: any }

export default function SerachScreen() {
  const [search, setSearch] = useState('')
  const { fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, 1.6)
  const inputFont = Math.round(16 * scale)
  const router = useRouter()
  const { userInfo } = useUserInfo()
  const selfId = userInfo?.userId
  const debouncedSearch = useDebounce(search, 1200)
  const skip = !debouncedSearch || search !== debouncedSearch
  const { data: friendData } = useGetFriendsListQuery(undefined, { skip })
  const { data: groupData } = useGetGroupListQuery(undefined, { skip })

  const listData = useMemo(() => {
    if (!debouncedSearch) return []
    const keyword = debouncedSearch.toLowerCase()
    const rows: SearchRow[] = []

    const friends = Array.isArray(friendData?.data)
      ? friendData.data.filter(friend => {
          const person = friendParty(friend, selfId)
          if (selfId != null && Number(person?.id) === Number(selfId)) return false
          const name = (person?.displayName || person?.nickname || '').toLowerCase()
          return name.includes(keyword)
        })
      : []

    const groups = Array.isArray(groupData?.data)
      ? groupData.data.filter(group => (group.name || '').toLowerCase().includes(keyword))
      : []

    if (friends.length) {
      rows.push({ type: 'header', title: '好友' })
      friends.forEach(friend => rows.push({ type: 'friend', data: friend }))
    }
    if (groups.length) {
      rows.push({ type: 'header', title: '群组' })
      groups.forEach(group => rows.push({ type: 'group', data: group }))
    }
    return rows
  }, [friendData, groupData, debouncedSearch, selfId])

  const handleChange = value => {
    setSearch(value)
  }

  const handleRemoveSearch = () => {
    setSearch('')
  }

  const goToFriendDetail = (item: any) => {
    router.push({
      pathname: `/friendDetail/${item.id}`,
      params: {
        displayName: item.displayName || item.nickname || '好友',
        avatar: item.avatar || '',
        remark: item.desc || '',
      },
    })
  }

  const goToGroupChat = (group: { id: number; name?: string; avatar?: string }) => {
    router.push({
      pathname: `/chats/groups/${group.id}`,
      params: {
        name: group.name || '群聊',
        avatar: group.avatar || '',
      },
    })
  }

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
            <Icons.EvilIcons name="search" size={Math.round(24 * scale)} color="#1F2937" />
          </View>
          <TextInput
            className="flex-grow bg-transparent text-left"
            allowFontScaling={false}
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
        <View style={{ flex: 1 }}>
          <FlashList
            data={listData}
            estimatedItemSize={50}
            getItemType={item => item.type}
            keyExtractor={(item, index) => {
              if (item.type === 'header') return `header-${item.title}`
              if (item.type === 'friend') {
                const person = friendParty(item.data, selfId)
                return `friend-${person?.id ?? index}`
              }
              return `group-${item.data?.id ?? index}`
            }}
            ListEmptyComponent={debouncedSearch ? <EmptySearchList /> : null}
            renderItem={({ item }) => {
              if (item.type === 'header') {
                return (
                  <View className="px-4 py-3">
                    <Text className="text-base font-medium text-[#737373]">{item.title}</Text>
                  </View>
                )
              }
              if (item.type === 'friend') {
                const person = friendParty(item.data, selfId)
                return (
                  <TouchableOpacity
                    className="flex flex-row px-4 items-center bg-white"
                    onPress={() => goToFriendDetail(person)}
                  >
                    <Image
                      className="rounded-lg my-2"
                      style={{ width: 36, height: 36 }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      recyclingKey={person.avatar || `search-friend-${person.id}`}
                      source={
                        person.avatar
                          ? { uri: person.avatar, width: 72, height: 72 }
                          : require('@/assets/images/friends.png')
                      }
                    />
                    <View className="ml-4 min-h-[48px] flex-1 flex-row items-center border-b border-[#000]/5">
                      <Text className="flex-1 text-base" numberOfLines={1}>
                        {person.displayName || person.nickname || '未知好友'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )
              }
              const group = item.data
              return (
                <TouchableOpacity
                  className="flex flex-row px-4 items-center bg-white"
                  onPress={() => goToGroupChat(group)}
                >
                  <Image
                    className="rounded-lg my-2"
                    style={{ width: 36, height: 36 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={group.avatar || `search-group-${group.id}`}
                    source={
                      group.avatar
                        ? { uri: group.avatar, width: 72, height: 72 }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="ml-4 min-h-[48px] flex-1 flex-row items-center border-b border-[#000]/5">
                    <Text className="flex-1 text-base" numberOfLines={1}>
                      {group.name || '未知群组'}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            }}
          />
        </View>
      </View>
    </>
  )
}
