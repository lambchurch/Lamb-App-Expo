import { FlashList } from '@shopify/flash-list'
import { LinearGradient } from 'expo-linear-gradient'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import _ from 'lodash'
import { useState, useMemo, useRef } from 'react'
import { Image, TouchableOpacity, View, Text, TextInput, Dimensions } from 'react-native'

import { LoginBtn, ShowWrapper, RouterbackButton } from '@/components'
import { screenOptionsHasTitleBack, getFirstLetter } from '@/utils'

export default function GroupAllFriends() {
  const router = useRouter()
  const [memberList, setMemberList] = useState([{}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}])
  const { id } = useLocalSearchParams()
  const flashListRef = useRef<FlashList<any>>(null)
  console.log('id', id)
  const friendData = [
    {
      id: 1,
      createdAt: '2025-05-21T12:44:50+08:00',
      updatedAt: '2025-05-21T12:44:50+08:00',
      ownerId: 1,
      contacteeId: 5,
      status: 1,
      contactee: {
        id: 5,
        displayName: 'Win',
        avatar: '',
        gender: '',
        desc: '',
        level: 0,
      },
    },
    {
      id: 1,
      createdAt: '2025-05-21T12:44:50+08:00',
      updatedAt: '2025-05-21T12:44:50+08:00',
      ownerId: 1,
      contacteeId: 5,
      status: 1,
      contactee: {
        id: 5,
        displayName: 'Pin',
        avatar: '',
        gender: '',
        desc: '',
        level: 0,
      },
    },
    {
      id: 1,
      createdAt: '2025-05-21T12:44:50+08:00',
      updatedAt: '2025-05-21T12:44:50+08:00',
      ownerId: 1,
      contacteeId: 5,
      status: 1,
      role: 'manager',
      contactee: {
        id: 5,
        displayName: 'Lin',
        avatar: '',
        gender: '',
        desc: '',
        level: 0,
      },
    },
  ]
  const mangerList = useMemo(() => {
    if (!friendData || !Array.isArray(friendData)) {
      return []
    }
    const flatData: any[] = []
    flatData.push({
      type: 'header',
      title: '管理员',
    })
    friendData
      .filter(friend => friend.role === 'manager')
      .sort((a, b) => {
        const nameA = a.contactee.displayName || ''
        const nameB = b.contactee.displayName || ''
        return nameA.localeCompare(nameB)
      })
      .forEach(group => {
        flatData.push({
          type: 'item',
          data: group,
        })
      })
    return flatData
  }, [friendData])
  const scrollToGroup = letter => {
    const index = groupIndexMap[letter]
    if (index !== undefined && flashListRef.current) {
      flashListRef.current.scrollToIndex({
        index,
        animated: true,
        viewPosition: 0, // 0表示将目标项滚动到顶部
      })
    }
  }
  // 处理好友数据，按字母分组
  const groupedFriends = useMemo(() => {
    if (!friendData || !Array.isArray(friendData)) {
      return []
    }

    // 按首字母分组
    const groups: { [key: string]: any[] } = {}

    friendData
      .filter(friend => friend.role !== 'manager')
      .forEach((friend: any) => {
        const friendInfo = friend.contactee
        const firstLetter = getFirstLetter(friendInfo.displayName || friendInfo.nickname || '未知')
        if (!groups[firstLetter]) {
          groups[firstLetter] = []
        }
        groups[firstLetter].push(friend)
      })

    // 转换为数组并排序
    const sortedGroups = Object.keys(groups)
      .sort()
      .map(letter => ({
        title: letter,
        data: groups[letter].sort((a, b) => {
          const nameA = a.contactee.displayName || a.contactee.nickname || ''
          const nameB = b.contactee.displayName || b.contactee.nickname || ''
          return nameA.localeCompare(nameB)
        }),
      }))

    return sortedGroups
  }, [friendData])
  // 处理数据生成索引和表头
  const { flatListData, stickyHeaderIndices, groupIndexMap } = useMemo(() => {
    const flatData: any[] = []
    const headerIndices: number[] = [0]
    const indexMap: { [key: string]: number } = {} // 记录每个分组的起始索引
    let currentIndex = mangerList.length
    // groupedFriends.push()
    groupedFriends.forEach(group => {
      // 添加分组标题（记录索引位置）
      indexMap[group.title] = currentIndex
      flatData.push({
        type: 'header',
        title: group.title,
      })
      headerIndices.push(currentIndex)
      currentIndex++

      // 添加分组内的项目
      group.data.forEach(friend => {
        flatData.push({
          type: 'item',
          data: friend,
        })
        currentIndex++
      })
    })

    return {
      flatListData: flatData,
      stickyHeaderIndices: headerIndices,
      groupIndexMap: indexMap, // 返回分组索引映射
    }
  }, [groupedFriends])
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
  const goToFriendsDetails = (index: number) => {
    router.push(`/friendDetail/${index}`)
  }
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '群成员',
        }}
      />
      <View style={{ flex: 1 }}>
        <FlashList
          data={[...mangerList, ...flatListData]}
          ref={flashListRef}
          renderItem={({ item, index }) => {
            if (item.type === 'header') {
              return (
                <View className="text-[#737373] bg-[#fafbfc] px-4 py-2 text-xs">
                  <Text className="font-medium">{item.title}</Text>
                </View>
              )
            }
            if (item.type === 'item') {
              return (
                <TouchableOpacity
                  className="flex flex-row px-4 items-center bg-white"
                  onPress={() => goToFriendsDetails(item.data.contactee.id)}
                >
                  <Image
                    className="rounded-lg my-2"
                    style={{ width: 36, height: 36 }}
                    source={
                      item.data.avatar
                        ? { uri: item.data.contactee.avatar }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="flex-1 h-14 flex-row items-center ml-4 border-b border-[#000]/5">
                    <Text className="text-base">
                      {item.data.contactee.displayName ||
                        item.data.contactee.nickname ||
                        '未知好友'}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            }
          }}
          stickyHeaderIndices={stickyHeaderIndices} // 分组头的索引
          estimatedItemSize={50}
        />
        {/* 右侧字母索引 */}
        {groupedFriends.length > 0 && renderIndexList()}
      </View>
    </>
  )
}
