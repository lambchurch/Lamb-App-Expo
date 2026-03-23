import { FlashList } from '@shopify/flash-list'
import dayjs from 'dayjs'
import { Stack, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Image, TouchableOpacity, View, Text, SectionList } from 'react-native'

import { useVerify, useAppDispatch } from '@/hooks'
import { useGetAddFriendsListQuery } from '@/services'
import { screenOptionsHasTitleBack, getFirstLetter } from '@/utils'

export default function AddFriendsList() {
  const router = useRouter()
  const flashListRef = useRef(null)
  const isVerify = useVerify()
  const { data: addfriendData1, isLoading: isFriendloading } = useGetAddFriendsListQuery(
    { page: 1 },
    {
      skip: !isVerify, //没有验证则不发送请求
    }
  )
  //  kContactsRequestRejected = -2
  //  kContactsRequestPending  = 0
  //  kContactsRequestAccepted = 1

  const addfriendData = {
    items: [
      {
        id: 1,
        createdAt: dayjs(),
        status: -2,
        contactee: {
          id: 1,
          displayName: '张三',
          avatar: 'https://picsum.photos/200/300',
        },
      },
      {
        id: 2,
        createdAt: '2025-11-13 09:09:09',
        status: 0,
        contactee: {
          id: 2,
          displayName: '王五',
          avatar: 'https://picsum.photos/200/300',
        },
      },
      {
        id: 3,
        createdAt: '2025-11-10 09:09:09',
        status: 1,
        contactee: {
          id: 3,
          displayName: '李四',
          avatar: 'https://picsum.photos/200/300',
        },
      },
      {
        id: 4,
        createdAt: '2025-11-08 09:09:09',
        status: 1,
        contactee: {
          id: 4,
          displayName: '赵六',
        },
      },
    ],
  }
  const groupedAddFriends = useMemo(() => {
    if (!addfriendData?.items || !Array.isArray(addfriendData.items)) {
      return []
    }

    // 按时间倒序排序（最新的在前面）
    const sortedData = [...addfriendData.items].sort((a, b) => {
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
      router.push(`/addFriendDetail/${item.id}`)
    } else if (item.status === -2) {
      //需要到用户信息页面 待添加
      router.push(`/friendDetail/${item.id}`)
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '新的好友',
          headerRight: () => (
            <View className="flex flex-row items-center">
              <TouchableOpacity
                onPress={() => {
                  router.push(`/addFriendSearch`)
                }}
              >
                <Text className="text-[#000]">添加好友</Text>
              </TouchableOpacity>
            </View>
          ),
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
                    source={
                      item.data.contactee.avatar
                        ? { uri: item.data.contactee.avatar }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="flex-1 h-14 flex-row items-center ml-4 border-b border-[#000]/5 justify-between">
                    <Text className="text-base">
                      {item.data.contactee.displayName || '未知好友'}
                    </Text>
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
