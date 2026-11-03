import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'

import { Icons } from '@/components'
import { useUserInfo, useVerify } from '@/hooks'
import {
  useGetFriendsListQuery,
  useGetGroupDetailQuery,
  useCreateGroupMutation,
  useInviteToGroupMutation,
} from '@/services'
import { getFirstLetter, plainHeaderItems, screenOptionsHasTitle } from '@/utils'
import { friendParty } from '@/utils/friendParty'

type SelectedUser = {
  id: number
  name: string
  avatar: string
}

function toUser(friend: any, selfId?: number): SelectedUser {
  const user = friendParty(friend, selfId)
  return {
    id: Number(user?.id),
    name: user?.displayName || user?.nickname || '未知好友',
    avatar: user?.avatar || '',
  }
}

function CheckCircle({ checked, disabled }: { checked: boolean; disabled?: boolean }) {
  return (
    <View
      className={`items-center justify-center rounded-full ${
        disabled
          ? 'bg-[#F2F2F7] border-[#E5E5EA]'
          : checked
            ? 'bg-[#1677FF] border-[#1677FF]'
            : 'border-[#C7C7CC]'
      }`}
      style={{ width: 22, height: 22, borderWidth: 1.5 }}
    >
      {checked && !disabled ? <Icons.Ionicons name="checkmark" size={14} color="#fff" /> : null}
    </View>
  )
}

function toMemberId(item: any) {
  const user = item?.contactee || item?.user || item
  const id = Number(user?.id ?? item?.id)
  return Number.isFinite(id) && id ? id : 0
}

export default function CreateGroupScreen() {
  const router = useRouter()
  const { groupId } = useLocalSearchParams()
  const inviteGroupId = Array.isArray(groupId) ? groupId[0] : groupId
  const isInviteMode = Boolean(inviteGroupId)
  const isVerify = useVerify()
  const { userInfo } = useUserInfo()
  const selfId = userInfo?.userId
  const flashListRef = useRef<FlashList<any>>(null)
  const avatarScrollRef = useRef<ScrollView>(null)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<SelectedUser[]>([])

  const { data: friendData } = useGetFriendsListQuery(undefined, { skip: !isVerify })
  const { data: groupDetail } = useGetGroupDetailQuery(
    { groupId: inviteGroupId },
    { skip: !isVerify || !isInviteMode }
  )
  const [createGroup, { data: createGroupData }] = useCreateGroupMutation()
  const [inviteToGroup, { isLoading: isInviting }] = useInviteToGroupMutation()

  const friends: SelectedUser[] = useMemo(() => {
    if (!friendData?.data || !Array.isArray(friendData.data)) return []
    return friendData.data
      .map(friend => toUser(friend, selfId))
      .filter(item => item.id && Number(item.id) !== Number(selfId))
  }, [friendData, selfId])

  const inGroupIds = useMemo(() => {
    if (!isInviteMode) return new Set<number>()
    const participants = Array.isArray(groupDetail?.data?.participants)
      ? groupDetail.data.participants
      : []
    return new Set(participants.map(toMemberId).filter(Boolean))
  }, [isInviteMode, groupDetail])

  const selectedIds = useMemo(() => new Set(selected.map(item => item.id)), [selected])
  const extraData = useMemo(
    () => `${selected.map(item => item.id).join(',')}|${[...inGroupIds].join(',')}`,
    [selected, inGroupIds]
  )

  const visibleFriends = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    if (!keyword) return friends
    return friends.filter(item => item.name.toLowerCase().includes(keyword))
  }, [friends, search])

  const groupedFriends = useMemo(() => {
    const groups: Record<string, SelectedUser[]> = {}
    visibleFriends.forEach(friend => {
      const letter = getFirstLetter(friend.name)
      if (!groups[letter]) groups[letter] = []
      groups[letter].push(friend)
    })
    return Object.keys(groups)
      .sort()
      .map(title => ({
        title,
        data: groups[title].sort((a, b) => a.name.localeCompare(b.name)),
      }))
  }, [visibleFriends])

  const { flatListData, groupIndexMap } = useMemo(() => {
    const flatData: any[] = []
    const indexMap: Record<string, number> = {}
    let currentIndex = 0

    groupedFriends.forEach(group => {
      indexMap[group.title] = currentIndex
      flatData.push({ type: 'header', title: group.title })
      currentIndex++
      group.data.forEach(friend => {
        flatData.push({ type: 'item', data: friend })
        currentIndex++
      })
    })

    return { flatListData: flatData, groupIndexMap: indexMap }
  }, [groupedFriends])

  useEffect(() => {
    if (selected.length > 0) {
      avatarScrollRef.current?.scrollToEnd({ animated: true })
    }
  }, [selected.length])

  const toggleUser = (user: SelectedUser) => {
    if (inGroupIds.has(user.id)) return
    setSelected(prev => {
      if (prev.some(item => item.id === user.id)) {
        return prev.filter(item => item.id !== user.id)
      }
      return [...prev, user]
    })
  }

  const scrollToGroup = (letter: string) => {
    const index = groupIndexMap[letter]
    if (index === undefined) return
    flashListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 })
  }
  const inviteToGroupFn = (formData: any, onSuccess?: () => void) => {
    inviteToGroup({
      body: formData,
    })
      .unwrap()
      .then(() => {
        if (onSuccess) onSuccess()
        else router.back()
      })
      .catch((err: any) => {
        Alert.alert('邀请失败', err?.data?.msg || '请稍后重试')
      })
  }
  const handleComplete = () => {
    if (selected.length === 0 || isInviting) return
    const params = {}

    //后续要换个邀请接口，这里只是临时处理
    params.inviteesId = selected.map(user => user.id)
    if (isInviteMode) {
      params.groupId = Number(inviteGroupId)
      console.log('params111', params)
      inviteToGroupFn(params)
      return
    }
    if (selected.length === 1) {
      const user = selected[0]
      router.replace({
        pathname: `/chats/friends/${user.id}`,
        params: { displayName: user.name, avatar: user.avatar },
      })
      return
    }
    createGroup({
      body: {
        name: '新群聊2',
        public: true,
      },
    }).then(res => {
      const group = res?.data?.data
      if (group?.id) {
        params.groupId = Number(group.id)
        inviteToGroupFn(params, () => router.replace('/friends'))
        return
      }
      Alert.alert('发起群聊失败', res?.error?.data?.msg || '请稍后重试')
    })
  }

  const handlePickExistingGroup = () => {
    const groups = Array.isArray(groupData?.data) ? groupData.data : []
    if (!groups.length) {
      Alert.alert('提示', '暂无已有群聊')
      return
    }
    Alert.alert(
      '选择一个已有的群',
      groups
        .slice(0, 8)
        .map((item: any) => item.name || '未命名群聊')
        .join('\n')
    )
  }

  const indexLetters = groupedFriends.map(group => group.title)
  const canComplete = selected.length > 0 && !isInviting
  const cancelButton = (
    <Pressable onPress={() => router.back()} hitSlop={12}>
      <Text className="text-base text-black">取消</Text>
    </Pressable>
  )
  const completeButton = (
    <Pressable
      disabled={!canComplete}
      onPress={handleComplete}
      className={canComplete ? 'bg-[#1677FF] px-3 py-1 rounded-md' : 'px-1 py-1'}
    >
      <Text className={canComplete ? 'text-white text-sm font-medium' : 'text-[#C7C7CC] text-base'}>
        {canComplete ? `完成 (${selected.length})` : '完成'}
      </Text>
    </Pressable>
  )

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: isInviteMode ? '选择联系人' : '发起群聊',
          headerLeft: () => cancelButton,
          headerRight: () => completeButton,
          unstable_headerLeftItems: () => plainHeaderItems(cancelButton),
          unstable_headerRightItems: () => plainHeaderItems(completeButton),
        }}
      />

      <KeyboardAvoidingView
        className="flex-1 bg-white"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View className="px-4 py-2 bg-white">
          <View className="flex-row items-center rounded-lg bg-zinc-200/80 px-2 min-h-[40px]">
            {selected.length > 0 ? (
              <ScrollView
                ref={avatarScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0, flexShrink: 1 }}
                contentContainerStyle={{ flexGrow: 0, alignItems: 'center', paddingVertical: 4 }}
              >
                {selected.map(user => (
                  <TouchableOpacity key={user.id} onPress={() => toggleUser(user)} className="mr-2">
                    <Image
                      className="rounded-lg"
                      style={{ width: 36, height: 36 }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      source={
                        user.avatar
                          ? { uri: user.avatar, width: 72, height: 72 }
                          : require('@/assets/images/friends.png')
                      }
                    />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <View className="pr-1">
                <Icons.EvilIcons name="search" size={24} color="#b5bec4" />
              </View>
            )}
            <TextInput
              className="flex-1 py-1 text-left"
              placeholder="搜索"
              placeholderTextColor="#9CA3AF"
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {search.length > 0 && (
              <Pressable className="p-2" onPress={() => setSearch('')}>
                <Icons.AntDesign name="close" size={14} className="icon text-gray-500" />
              </Pressable>
            )}
          </View>
        </View>

        <View className="flex-1 bg-[#fafbfc]">
          <FlashList
            ref={flashListRef}
            data={flatListData}
            extraData={extraData}
            estimatedItemSize={56}
            // ListHeaderComponent={
            //   search.trim() ? null : (
            //     <View className="bg-white">
            //       <TouchableOpacity
            //         className="flex-row items-center px-4 bg-white"
            //         onPress={handlePickExistingGroup}
            //       >
            //         <View className="flex-1 h-14 flex-row items-center border-b border-[#000]/5">
            //           <Text className="text-base text-[#333]">选择一个已有的群</Text>
            //         </View>
            //         <Icons.Entypo name="chevron-right" size={18} color="#C7C7CC" />
            //       </TouchableOpacity>
            //       <View className="bg-[#fafbfc] px-4 py-2">
            //         <Text className="text-xs text-[#737373] font-medium">创建新群聊</Text>
            //       </View>
            //     </View>
            //   )
            // }
            renderItem={({ item }) => {
              if (item.type === 'header') {
                return (
                  <View className="bg-[#fafbfc] px-4 py-2">
                    <Text className="text-xs text-[#737373] font-medium">{item.title}</Text>
                  </View>
                )
              }
              const user: SelectedUser = item.data
              const checked = selectedIds.has(user.id)
              const inGroup = inGroupIds.has(user.id)
              return (
                <TouchableOpacity
                  className="flex-row items-center px-4 bg-white"
                  onPress={() => toggleUser(user)}
                  activeOpacity={inGroup ? 1 : 0.7}
                  disabled={inGroup}
                >
                  <CheckCircle checked={checked} disabled={inGroup} />
                  <Image
                    className="rounded-lg ml-3 my-2"
                    style={{ width: 45, height: 45 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    recyclingKey={user.avatar || `invite-${user.id}`}
                    source={
                      user.avatar
                        ? { uri: user.avatar, width: 80, height: 80 }
                        : require('@/assets/images/friends.png')
                    }
                  />
                  <View className="flex-1 h-14 flex-row items-center ml-3 border-b border-[#000]/5">
                    <Text
                      className={`text-base ${inGroup ? 'text-[#C7C7CC]' : 'text-[#333]'}`}
                      numberOfLines={1}
                    >
                      {user.name}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            }}
            ListEmptyComponent={
              <View className="items-center py-16">
                <Text className="text-sm text-[#999]">
                  {search.trim() ? '没有找到好友' : '暂无好友'}
                </Text>
              </View>
            }
          />
          {indexLetters.length > 0 && (
            <View className="absolute right-1 top-1/2 -translate-y-1/2 items-center">
              {indexLetters.map(letter => (
                <TouchableOpacity
                  key={letter}
                  className="px-1 py-0.5"
                  onPress={() => scrollToGroup(letter)}
                >
                  <Text className="text-[10px] text-[#1677FF] font-medium">{letter}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </>
  )
}
