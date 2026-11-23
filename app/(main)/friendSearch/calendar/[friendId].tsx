import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'

import { dayKey, dayRange, openFriendRecord, paramText } from '@/components/chat/groupRecord'
import MonthCalendar from '@/components/common/MonthCalendar'
import { useUserInfo } from '@/hooks'
import { listChatMessageTimes, searchChatMessages } from '@/services/chat-db'
import { getChatKey } from '@/services/chat-key'
import { screenOptionsHasTitleBack } from '@/utils'

export default function FriendSearchCalendarScreen() {
  const params = useLocalSearchParams()
  const friendId = paramText(params.friendId)
  const friend = {
    id: friendId,
    name: paramText(params.displayName) || '好友',
    avatar: paramText(params.avatar),
  }
  const { userInfo } = useUserInfo()
  const selfId = String(userInfo?.userId ?? '')
  const chatKey = useMemo(
    () => (friendId && selfId ? getChatKey('member', friendId, selfId) : ''),
    [friendId, selfId]
  )
  const [activeDays, setActiveDays] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!chatKey) return
    let cancelled = false
    listChatMessageTimes(chatKey).then(times => {
      if (cancelled) return
      setActiveDays(new Set(times.map(dayKey)))
    })
    return () => {
      cancelled = true
    }
  }, [chatKey])

  const openDay = async (key: string) => {
    if (!chatKey || !activeDays.has(key)) return
    const { from, to } = dayRange(key)
    const rows = await searchChatMessages(chatKey, { from, to, oldestFirst: true, limit: 1 })
    if (rows[0]) openFriendRecord(friend, rows[0])
  }

  return (
    <>
      <Stack.Screen options={{ ...screenOptionsHasTitleBack, title: '按日期查找' }} />
      <MonthCalendar
        markedDays={activeDays}
        disableUnmarked
        pickerTitle="选择聊天日期"
        onSelectDay={openDay}
      />
    </>
  )
}
