import { FlashList } from '@shopify/flash-list'
import { Stack, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Image, TouchableOpacity, View, Text, SectionList } from 'react-native'

import { LoginBtn, ShowWrapper, Search } from '@/components'
import Icons from '@/components/common/Icons'
import { useVerify, useAppDispatch } from '@/hooks'
import { useGetFriendsListQuery, useLazyGetFriendsListQuery } from '@/services'
import { screenOptionsHasTitle, getFirstLetter } from '@/utils'

export default function FriendsScreen() {
  const router = useRouter()
  const dispatch = useAppDispatch()
  const isVerify = useVerify()
  const flashListRef = useRef<FlashList<any>>(null)
  // const [isVerify, setIsVerify] = useState(true)
  const { data, isLoading, error, isError, isSuccess } = useGetFriendsListQuery(undefined, {
    skip: !isVerify, //没有验证则不发送请求
  })
  // const data = {
  //   data: [
  //     {
  //       id: '1',
  //       name: '张三',
  //       description: '张三的描述',
  //
  //     },
  //     {
  //       id: '2',
  //       name: '李四',
  //     },
  //     {
  //       id: '3',
  //       name: 'w四',
  //     },
  //     {
  //       id: '4',
  //       name: 'y李四',
  //     },
  //     {
  //       id: '5',
  //       name: 'z李四',
  //     },
  //     {
  //       id: '5',
  //       name: 'a李四',
  //     },
  //     {
  //       id: '5',
  //       name: 'b李四',
  //     },
  //     {
  //       id: '5',
  //       name: 'c李四',
  //     },
  //     {
  //       id: '5',
  //       name: 'd李四',
  //     },
  //     {
  //       id: '5',
  //       name: 'e李四',
  //     },
  //   ],
  // }

  // 处理好友数据，按字母分组
  const groupedFriends = useMemo(() => {
    if (!data?.data || !Array.isArray(data.data)) {
      return []
    }

    // 按首字母分组
    const groups: { [key: string]: any[] } = {}

    data.data.forEach((friend: any) => {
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
    console.log('sourtedGroups', sortedGroups)

    return sortedGroups
  }, [data])
  // 将分组数据转换为扁平化的列表
  const { flatListData, stickyHeaderIndices, groupIndexMap } = useMemo(() => {
    const flatData: any[] = []
    const headerIndices: number[] = []
    const indexMap: { [key: string]: number } = {} // 记录每个分组的起始索引
    let currentIndex = 0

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
  const goTodetails = (index: number) => {
    router.push(`/friendDetail/${index}`)
  }
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '好友',
        }}
      />
      <View className="flex flex-row px-4 bg-white">
        <View className="w-11/12">
          <Search className="flex-1" />
        </View>
        <Icons.Feather name="user-plus" size={28} className="icon text-[#1677FF] ml-2" />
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
          data={flatListData}
          ref={flashListRef}
          renderItem={({ item, index }) => {
            if (item.type === 'header') {
              return (
                <View className="text-[#737373] bg-[#fafbfc] px-4 py-2 text-xs">
                  <Text className="font-medium">{item.title}</Text>
                </View>
              )
            }
            return (
              <TouchableOpacity
                className="flex flex-row px-4 items-center bg-white"
                onPress={() => goTodetails(item.data.contactee.id)}
              >
                <Image
                  className="rounded-sm my-2"
                  style={{ width: 36, height: 36 }}
                  source={
                    item.data.avatar
                      ? { uri: item.data.contactee.avatar }
                      : require('@/assets/images/friends.png')
                  }
                />
                <View className="flex-1 h-12 flex-row items-center ml-4 border-b border-[#000]/5">
                  <Text className="text-base">
                    {item.data.contactee.displayName || item.data.contactee.nickname || '未知好友'}
                  </Text>
                </View>
              </TouchableOpacity>
            )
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
