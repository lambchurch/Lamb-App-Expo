import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import { Stack, useRouter } from 'expo-router'
import { useCallback, useMemo, useRef, useState } from 'react'
import { RefreshControl, TouchableOpacity, View, Text } from 'react-native'

import { LoginBtn, ShowWrapper, Search } from '@/components'
import Icons from '@/components/common/Icons'
import { useVerify, useAppDispatch, useAddFriendsInfo, useUserInfo } from '@/hooks'
import { useGetFriendsListQuery, useGetGroupListQuery } from '@/services'
import { screenOptionsHasTitle, getFirstLetter } from '@/utils'
import { friendParty } from '@/utils/friendParty'

export default function FriendsScreen() {
  const router = useRouter()
  const dispatch = useAppDispatch()
  const isVerify = useVerify()
  const { userInfo } = useUserInfo()
  const selfId = userInfo?.userId
  const flashListRef = useRef<FlashList<any>>(null)
  const [refreshing, setRefreshing] = useState(false)
  const { data: friendData, refetch: refetchFriends } = useGetFriendsListQuery(undefined, {
    skip: !isVerify, //没有验证则不发送请求
  })
  const { data: groupData, refetch: refetchGroups } = useGetGroupListQuery(undefined, {
    skip: !isVerify, //没有验证则不发送请求
  })
  //統計待處理的個數
  const { addFriendsList: addfriendData, refetch: refetchAddFriends } = useAddFriendsInfo()

  const groupsList = useMemo(() => {
    if (!groupData?.data || !Array.isArray(groupData.data)) {
      return []
    }
    const flatData: any[] = []
    flatData.push({
      type: 'header',
      title: '我的群组',
    })
    groupData.data
      .slice()
      .sort((a, b) => {
        const nameA = a.name || ''
        const nameB = b.name || ''
        return nameA.localeCompare(nameB)
      })
      .forEach(group => {
        flatData.push({
          type: 'item',
          key: 'group',
          data: group,
        })
      })
    return flatData

    // 排序
  }, [groupData])

  // 处理好友数据，按字母分组
  const groupedFriends = useMemo(() => {
    if (!friendData?.data || !Array.isArray(friendData.data)) {
      return []
    }

    // 按首字母分组
    const groups: { [key: string]: any[] } = {}

    friendData.data.forEach((friend: any) => {
      const friendInfo = friendParty(friend, selfId)
      if (selfId != null && Number(friendInfo?.id) === Number(selfId)) return
      const firstLetter = getFirstLetter(friendInfo.displayName || friendInfo.nickname || '未知')
      if (!groups[firstLetter]) {
        groups[firstLetter] = []
      }
      groups[firstLetter].push({ ...friend, party: friendInfo })
    })

    // 转换为数组并排序
    const sortedGroups = Object.keys(groups)
      .sort()
      .map(letter => ({
        title: letter,
        data: groups[letter].sort((a, b) => {
          const nameA = a.party?.displayName || a.party?.nickname || ''
          const nameB = b.party?.displayName || b.party?.nickname || ''
          return nameA.localeCompare(nameB)
        }),
      }))

    return sortedGroups
  }, [friendData, selfId])
  // 处理数据生成索引和表头
  const { flatListData, groupIndexMap } = useMemo(() => {
    const flatData: any[] = []
    const indexMap: { [key: string]: number } = {}
    let currentIndex = 0

    // 先处理群组数据
    if (groupsList.length > 0) {
      groupsList.forEach(group => {
        flatData.push(group)
        currentIndex++
      })
    }

    // 再处理好友数据
    groupedFriends.forEach(group => {
      indexMap[group.title] = currentIndex
      flatData.push({
        type: 'header',
        title: group.title,
      })
      currentIndex++

      group.data.forEach(friend => {
        flatData.push({
          type: 'item',
          key: 'friends',
          data: friend,
        })
        currentIndex++
      })
    })

    return {
      flatListData: flatData,
      groupIndexMap: indexMap,
    }
  }, [groupedFriends, groupsList])
  const scrollToGroup = (letter: string) => {
    const index = groupIndexMap[letter]
    if (index !== undefined && flashListRef.current) {
      flashListRef.current.scrollToIndex({
        index,
        animated: true,
        viewPosition: 0, // 0表示将目标项滚动到顶部
      })
    }
  }
  // 渲染索引列表（右侧字母导航）
  const renderIndexList = () => {
    const letters = groupedFriends.map(group => group.title)

    return (
      <View className="absolute right-2 top-1/2 -translate-y-1/2 flex-col items-center">
        {letters.map((letter, index) => (
          <TouchableOpacity
            key={letter}
            className="py-1 px-2"
            onPress={() => scrollToGroup(letter)}
          >
            <Text className="text-xs text-[#1677FF] font-medium">{letter}</Text>
          </TouchableOpacity>
        ))}
      </View>
    )
  }
  const goToFriendsDetails = item => {
    router.push({
      pathname: `/friendDetail/${item.id}`,
      params: {
        displayName: item.displayName,
        avatar: item.avatar,
        remark: item.desc,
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
  const goToAddFriends = () => {
    router.push(`/addFriendDetail`)
  }
  const goToAddFriendSearch = () => {
    router.push(`/addFriendSearch`)
  }
  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await Promise.all([refetchFriends(), refetchGroups(), refetchAddFriends()])
    } finally {
      setRefreshing(false)
    }
  }, [refetchFriends, refetchGroups, refetchAddFriends])
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '好友',
        }}
      />
      <View className="flex-row items-center bg-white px-4">
        <View className="flex-1">
          <Search onPress={() => router.push('/search')} />
        </View>
        <TouchableOpacity
          className="ml-2 h-9 w-9 items-center justify-center"
          onPress={() => goToAddFriendSearch()}
        >
          <Icons.Feather name="user-plus" size={28} color="#1677FF" />
        </TouchableOpacity>
      </View>
      {addfriendData?.data?.items.length > 0 && (
        <TouchableOpacity onPress={() => goToAddFriends()}>
          <View className="flex flex-row px-4 py-2 pt-4  bg-white items-center justify-between">
            <View className="flex-row items-center">
              <Image
                className="rounded-lg"
                style={{ width: 45, height: 45 }}
                source={require('@/assets/images/friends.png')}
              />
              <Text className="ml-4">新的朋友</Text>
            </View>
            <View className="min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#1677FF] px-1">
              <Text className="text-xs text-white">{addfriendData.data?.items.length}</Text>
            </View>
          </View>
        </TouchableOpacity>
      )}
      <View style={{ flex: 1 }}>
        <FlashList
          data={flatListData}
          ref={flashListRef}
          keyExtractor={(item, index) => {
            if (item.type === 'header') return `header-${item.title}-${index}`
            if (item.key === 'group') return `group-${item.data?.id ?? index}`
            if (item.key === 'friends') {
              return `friend-${item.data?.party?.id ?? item.data?.contactee?.id ?? item.data?.id ?? index}`
            }
            return `row-${index}`
          }}
          getItemType={item => item.type}
          renderItem={({ item }) => {
            if (item.type === 'header') {
              return (
                <View className="bg-[#fafbfc] px-4 py-3">
                  <Text className="text-xs font-medium text-[#737373]">{item.title}</Text>
                </View>
              )
            }
            if (item.type === 'item' && item.key == 'friends') {
              const person = item.data.party || friendParty(item.data, selfId)
              return (
                <TouchableOpacity
                  className="flex flex-row px-4 items-center bg-white"
                  onPress={() => goToFriendsDetails(person)}
                >
                  <Image
                    className="rounded-lg my-2"
                    style={{ width: 45, height: 45 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={person.avatar || `friend-${person.id}`}
                    placeholder={require('@/assets/images/friends.png')}
                    source={
                      person.avatar
                        ? { uri: person.avatar, width: 72, height: 72 }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="ml-4 min-h-[56px] flex-1 flex-row items-center border-b border-[#000]/5">
                    <Text className="flex-1 text-base" numberOfLines={1}>
                      {person.displayName || person.nickname || '未知好友'}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            }
            if (item.type === 'item' && item.key == 'group') {
              return (
                <TouchableOpacity
                  className="flex flex-row px-4 items-center bg-white"
                  onPress={() => goToGroupChat(item.data)}
                >
                  <Image
                    className="rounded-lg my-2"
                    style={{ width: 45, height: 45 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={item.data.avatar || `group-${item.data.id}`}
                    placeholder={require('@/assets/images/friends.png')}
                    source={
                      item.data.avatar
                        ? { uri: item.data.avatar, width: 72, height: 72 }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="ml-4 min-h-[56px] flex-1 flex-row items-center border-b border-[#000]/5">
                    <Text className="flex-1 text-base" numberOfLines={1}>
                      {item.data.name || '未知群组'}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            }
            return null
          }}
          estimatedItemSize={50}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
        {/* 右侧字母索引 */}
        {groupedFriends.length > 0 && renderIndexList()}
      </View>
    </>
  )
}
