import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'

import { dayKey, dayRange, openGroupRecord, paramText } from '@/components/chat/groupRecord'
import MonthCalendar from '@/components/common/MonthCalendar'
import { listChatMessageTimes, searchChatMessages } from '@/services/chat-db'
import { getChatKey } from '@/services/chat-key'
import { screenOptionsHasTitleBack } from '@/utils'

export default function GroupSearchCalendarScreen() {
  const params = useLocalSearchParams()
  const groupId = paramText(params.groupId)
  const group = {
    id: groupId,
    name: paramText(params.name) || '群聊',
    avatar: paramText(params.avatar),
  }
  const chatKey = useMemo(() => (groupId ? getChatKey('group', groupId) : ''), [groupId])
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
    if (rows[0]) openGroupRecord(group, rows[0])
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
