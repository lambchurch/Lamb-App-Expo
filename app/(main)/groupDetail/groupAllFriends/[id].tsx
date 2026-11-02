import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { useMemo, useRef } from 'react'
import { TouchableOpacity, View, Text } from 'react-native'

import { ShowWrapper } from '@/components'
import { useVerify } from '@/hooks'
import { useGetGroupDetailQuery } from '@/services'
import { screenOptionsHasTitleBack, getFirstLetter } from '@/utils'

function toMember(item: any) {
  const user = item?.contactee || item?.user || item
  return {
    id: user?.id ?? item?.id,
    displayName:
      user?.displayName || user?.nickname || item?.displayName || item?.nickname || '未知',
    avatar: user?.avatar || item?.avatar || '',
  }
}

export default function GroupAllFriends() {
  const router = useRouter()
  const { id: groupId } = useLocalSearchParams()
  const flashListRef = useRef<FlashList<any>>(null)
  const isVerify = useVerify()
  const {
    data: groupDetail,
    error,
    refetch,
    isFetching,
    isError,
    isSuccess,
  } = useGetGroupDetailQuery(
    { groupId },
    {
      skip: !isVerify || !groupId,
    }
  )

  const groupDetailData = useMemo(() => {
    if (isSuccess && groupDetail) {
      return groupDetail.data
    }
    return {}
  }, [isSuccess, groupDetail])

  const managers = useMemo(() => {
    const list = Array.isArray(groupDetailData?.managers) ? groupDetailData.managers : []
    return list.map(toMember).filter(item => item.id)
  }, [groupDetailData])

  const participants = useMemo(() => {
    const list = Array.isArray(groupDetailData?.participants) ? groupDetailData.participants : []
    return list.map(toMember).filter(item => item.id)
  }, [groupDetailData])

  const managerIds = useMemo(() => new Set(managers.map(item => String(item.id))), [managers])

  const groupedFriends = useMemo(() => {
    const groups: { [key: string]: ReturnType<typeof toMember>[] } = {}
    participants
      .filter(member => !managerIds.has(String(member.id)))
      .forEach(member => {
        const firstLetter = getFirstLetter(member.displayName)
        if (!groups[firstLetter]) groups[firstLetter] = []
        groups[firstLetter].push(member)
      })

    return Object.keys(groups)
      .sort()
      .map(letter => ({
        title: letter,
        data: groups[letter].sort((a, b) => a.displayName.localeCompare(b.displayName)),
      }))
  }, [participants, managerIds])

  const { listData, stickyHeaderIndices, groupIndexMap } = useMemo(() => {
    const data: any[] = []
    const headerIndices: number[] = []
    const indexMap: { [key: string]: number } = {}

    if (managers.length) {
      headerIndices.push(data.length)
      data.push({ type: 'header', title: '管理员' })
      managers.forEach(member => {
        data.push({ type: 'item', data: member })
      })
    }

    groupedFriends.forEach(group => {
      indexMap[group.title] = data.length
      headerIndices.push(data.length)
      data.push({
        type: 'header',
        title: group.title,
      })
      group.data.forEach(member => {
        data.push({
          type: 'item',
          data: member,
        })
      })
    })

    return {
      listData: data,
      stickyHeaderIndices: headerIndices,
      groupIndexMap: indexMap,
    }
  }, [managers, groupedFriends])

  const scrollToGroup = (letter: string) => {
    const index = groupIndexMap[letter]
    if (index !== undefined && flashListRef.current) {
      flashListRef.current.scrollToIndex({
        index,
        animated: true,
        viewPosition: 0,
      })
    }
  }

  const renderIndexList = () => {
    const letters = groupedFriends.map(group => group.title)

    return (
      <View className="absolute right-2 top-1/2 -translate-y-1/2 flex-col items-center">
        {letters.map(letter => (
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

  const goToFriendsDetails = (member: ReturnType<typeof toMember>) => {
    router.push({
      pathname: `/friendDetail/${member.id}`,
      params: {
        displayName: member.displayName,
        avatar: member.avatar,
      },
    })
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '群成员',
        }}
      />
      <ShowWrapper
        error={error}
        isError={isError}
        refetch={refetch}
        isFetching={isFetching}
        isSuccess={isSuccess}
        dataLength={listData.length}
        type="list"
      >
        <View style={{ flex: 1 }}>
          <FlashList
            data={listData}
            ref={flashListRef}
            extraData={listData.length}
            keyExtractor={(item, index) => {
              if (item.type === 'header') return `header-${item.title}-${index}`
              return `member-${item.data?.id ?? index}`
            }}
            getItemType={item => item.type}
            renderItem={({ item }) => {
              if (item.type === 'header') {
                return (
                  <View
                    className="bg-[#fafbfc] px-4 py-2"
                    style={{ height: 36, justifyContent: 'center' }}
                  >
                    <Text className="text-xs font-medium text-[#737373]">{item.title}</Text>
                  </View>
                )
              }
              const member = item.data
              return (
                <TouchableOpacity
                  className="flex flex-row px-4 items-center bg-white"
                  style={{ height: 56 }}
                  onPress={() => goToFriendsDetails(member)}
                >
                  <Image
                    className="rounded-lg"
                    style={{ width: 45, height: 45 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={member.avatar || `member-${member.id}`}
                    source={
                      member.avatar
                        ? { uri: member.avatar, width: 72, height: 72 }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="flex-1 h-14 flex-row items-center ml-4 border-b border-[#000]/5">
                    <Text className="text-base">{member.displayName || '未知好友'}</Text>
                  </View>
                </TouchableOpacity>
              )
            }}
            stickyHeaderIndices={stickyHeaderIndices}
            estimatedItemSize={56}
            bounces={false}
            overScrollMode="never"
          />
          {groupedFriends.length > 0 && renderIndexList()}
        </View>
      </ShowWrapper>
    </>
  )
}
