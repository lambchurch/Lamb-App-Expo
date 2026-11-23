import { FlashList } from '@shopify/flash-list'
import dayjs from 'dayjs'
import { Stack, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Image } from 'expo-image'
import { TouchableOpacity, Pressable, View, Text, SectionList } from 'react-native'

import { useAddFriendsInfo } from '@/hooks'
import { screenOptionsHasTitleBack, getFirstLetter, plainHeaderItems } from '@/utils'

export default function AddFriendsList() {
  const router = useRouter()
  const flashListRef = useRef(null)
  const { addFriendsList: addfriendData, isLoading } = useAddFriendsInfo()
  //  kContactsRequestRejected = -2
  //  kContactsRequestPending  = 0
  //  kContactsRequestAccepted = 1

  // const addfriendData = {
  //   data: {
  //     items: [
  //       {
  //         id: 1,
  //         createdAt: '2026-03-31T22:55:09.701+08:00',
  //         updatedAt: '2026-03-31T22:55:09.701+08:00',
  //         ownerId: 340,
  //         receiverId: 1,
  //         message: '你好加我好友',
  //         status: 0,
  //         sender: {
  //           id: 340,
  //           displayName: '测试5',
  //           avatar:
  //             'http://oss.dev.psyche2024.com/ark-pub/member/7235e04a-bfa6-4315-9a1f-b44903626c24.JPG',
  //           gender: '',
  //           desc: '',
  //           level: 0,
  //         },
  //         receiver: null,
  //       },
  //     ],
  //   },
  // }
  const groupedAddFriends = useMemo(() => {
    if (!addfriendData?.data?.items || !Array.isArray(addfriendData.data.items)) {
      return []
    }

    // 按时间倒序排序（最新的在前面）
    const sortedData = [...addfriendData.data.items].sort((a, b) => {
      return dayjs(b.createdAt).valueOf() - dayjs(a.createdAt).valueOf()
    })

    // 分组函数
    const getTimeGroup = dateString => {
      const date = dayjs(dateString)
      const now = dayjs()
      const diffHours = now.diff(date, 'hour')
      const diffDays = now.diff(date, 'day')

      if (diffHours < 1) {
        return '刚刚'
      } else if (diffDays < 3) {
        return '近三天'
      } else {
        return '三天前'
      }
    }

    // 按分组组织数据
    const groupedData = {}

    sortedData.forEach(item => {
      const groupTitle = getTimeGroup(item.createdAt)
      if (!groupedData[groupTitle]) {
        groupedData[groupTitle] = []
      }
      groupedData[groupTitle].push(item)
    })

    // 按指定顺序排列组
    const groupOrder = ['刚刚', '近三天', '三天前']
    const result = []

    groupOrder.forEach(groupTitle => {
      if (groupedData[groupTitle]) {
        result.push({
          title: groupTitle,
          data: groupedData[groupTitle],
        })
      }
    })

    return result
  }, [addfriendData])

  // 处理数据生成列表所需格式
  const flatListData = useMemo(() => {
    const flatData = []
    const headerIndices = []
    let currentIndex = 0

    groupedAddFriends.forEach(group => {
      // 添加分组标题
      flatData.push({
        type: 'header',
        title: group.title,
      })
      headerIndices.push(currentIndex)
      currentIndex++

      // 添加分组内的项目
      group.data.forEach(item => {
        flatData.push({
          type: 'item',
          data: item,
        })
        currentIndex++
      })
    })

    return flatData
  }, [groupedAddFriends])
  const statusConstant = {
    '-2': '已拒绝',
    0: '待处理',
    1: '已同意',
  }
  const goToAddFriendsDetails = item => {
    if (item.status === 1) {
      router.push(`/friendDetail/${item.id}`)
    } else if (item.status === 0) {
      router.push({
        pathname: `/addFriendDetail/${item.id}`,
        params: {
          displayName: item.sender.displayName,
          avatar: item.sender.avatar,
          remark: item.message,
        },
      })
    } else if (item.status === -2) {
      //需要到用户信息页面 待添加
      router.push(`/friendDetail/${item.id}`)
    }
  }

  const addFriendButton = (
    <Pressable onPress={() => router.push('/addFriendSearch')} hitSlop={12}>
      <Text className="text-[#000]">添加好友</Text>
    </Pressable>
  )

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '新的好友',
          headerRight: () => addFriendButton,
          unstable_headerRightItems: () => plainHeaderItems(addFriendButton),
        }}
      />
      <View style={{ flex: 1, paddingTop: 10 }} className="bg-white">
        <FlashList
          data={flatListData}
          ref={flashListRef}
          renderItem={({ item, index }) => {
            if (item.type === 'header') {
              return (
                <View className="bg-white px-4 py-2">
                  <Text className="font-medium text-[#737373] text-xs">{item.title}</Text>
                </View>
              )
            }
            if (item.type === 'item') {
              return (
                <TouchableOpacity
                  className="flex flex-row px-4 items-center bg-white"
                  onPress={() => goToAddFriendsDetails(item.data)}
                >
                  <Image
                    className="rounded-lg my-2"
                    style={{ width: 36, height: 36 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={item.data.sender.avatar || `req-${item.data.sender.id}`}
                    source={
                      item.data.sender.avatar
                        ? { uri: item.data.sender.avatar, width: 72, height: 72 }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="flex-1 h-14 flex-row items-center ml-4 border-b border-[#000]/5 justify-between">
                    <Text className="text-base">{item.data.sender.displayName || '未知好友'}</Text>
                    <Text className="text-xs text-[#737373]">
                      {statusConstant[item.data.status]}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            }
          }}
          estimatedItemSize={50}
        />
      </View>
    </>
  )
}
