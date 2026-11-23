import { Image } from 'expo-image'
import { router } from 'expo-router'
import { useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'

import { useUserInfo, useVerify } from '@/hooks'
import { useTextCipherVersion } from '@/hooks/useOrgAesKey'
import { useGetGroupDetailQuery } from '@/services'
import { getMessagePreview, WSMessage } from '@/types/message'

const DEFAULT_AVATAR = require('@/assets/images/friends.png')
const WEEKDAY = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

export type GroupMember = {
  id: string
  displayName: string
  nickname: string
  avatar: string
}

export function paramText(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || '' : value || ''
}

export function formatRecordTime(createdAt: number) {
  const ms = createdAt > 1e12 ? createdAt : createdAt * 1000
  const date = new Date(ms)
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startThat = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const hm = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  if (startThat === startToday) return hm
  const diffDays = Math.round((startToday - startThat) / 86400000)
  if (diffDays > 0 && diffDays < 7) return WEEKDAY[date.getDay()]
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function dayKey(createdAt: number) {
  const ms = createdAt > 1e12 ? createdAt : createdAt * 1000
  const date = new Date(ms)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function dayRange(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  const start = new Date(year, month - 1, day)
  const end = new Date(year, month - 1, day + 1)
  return {
    from: Math.floor(start.getTime() / 1000),
    to: Math.floor(end.getTime() / 1000),
  }
}

export function useGroupMembers(groupId: string) {
  const isVerify = useVerify()
  const { userInfo } = useUserInfo()
  const { data, isFetching, isSuccess } = useGetGroupDetailQuery(
    { groupId },
    { skip: !groupId || !isVerify, refetchOnMountOrArgChange: true, refetchOnFocus: true }
  )

  const members = useMemo(() => {
    const map = new Map<string, GroupMember>()
    const lists = [...(data?.data?.participants || []), ...(data?.data?.managers || [])]
    lists.forEach((item: any) => {
      const user = item?.contactee || item?.user || item
      const id = user?.id ?? item?.id
      if (!id) return
      const displayName = user?.displayName || user?.nickname || item?.displayName || '群成员'
      const nickname = user?.nickname && user.nickname !== displayName ? String(user.nickname) : ''
      map.set(String(id), {
        id: String(id),
        displayName,
        nickname,
        avatar: user?.avatar || item?.avatar || '',
      })
    })
    const selfId = userInfo?.userId ? String(userInfo.userId) : ''
    if (selfId && !map.has(selfId)) {
      map.set(selfId, {
        id: selfId,
        displayName: userInfo?.displayName || '我',
        nickname: '',
        avatar: userInfo?.avatar || '',
      })
    }
    return Array.from(map.values())
  }, [data, userInfo])

  return { members, isFetching, isSuccess }
}

export function memberName(members: GroupMember[], source: number) {
  return members.find(member => member.id === String(source))?.displayName || '群成员'
}

export function memberAvatar(members: GroupMember[], source: number) {
  return members.find(member => member.id === String(source))?.avatar || ''
}

export function openGroupRecord(
  group: { id: string; name: string; avatar: string },
  message: WSMessage
) {
  if (!message.id) return
  const params = new URLSearchParams({
    name: group.name,
    avatar: group.avatar,
    focusId: String(message.id),
    focusAt: String(message.createdAt),
  })
  router.dismissTo(`/chats/groups/${group.id}?${params.toString()}`)
}

export function openFriendRecord(
  friend: { id: string; name: string; avatar: string },
  message: WSMessage
) {
  if (!message.id || !friend.id) return
  const params = new URLSearchParams({
    displayName: friend.name,
    avatar: friend.avatar,
    focusId: String(message.id),
    focusAt: String(message.createdAt),
  })
  router.dismissTo(`/chats/friends/${friend.id}?${params.toString()}`)
}

export function ChatRecordRow({
  message,
  name,
  avatar,
  onPress,
}: {
  message: WSMessage
  name: string
  avatar?: string
  onPress: () => void
}) {
  useTextCipherVersion()
  return (
    <Pressable onPress={onPress} className="flex-row items-center bg-white px-4">
      <Image
        source={avatar ? { uri: avatar, width: 80, height: 80 } : DEFAULT_AVATAR}
        style={{ width: 45, height: 45, borderRadius: 8 }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
      <View className="ml-3 flex-1 border-b border-[#000]/5 py-3">
        <View className="flex-row items-center justify-between">
          <Text className="text-[15px] text-[#111]" numberOfLines={1}>
            {name}
          </Text>
          <Text className="ml-3 text-xs text-[#b2b2b2]">{formatRecordTime(message.createdAt)}</Text>
        </View>
        <Text className="mt-1 text-[15px] text-[#111]" numberOfLines={2}>
          {getMessagePreview(message)}
        </Text>
      </View>
    </Pressable>
  )
}
