import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, Text } from 'react-native'

import {
  ChatRecordRow,
  memberAvatar,
  openGroupRecord,
  paramText,
  useGroupMembers,
} from '@/components/chat/groupRecord'
import { searchChatMessages } from '@/services/chat-db'
import { getChatKey } from '@/services/chat-key'
import { WSMessage } from '@/types/message'
import { screenOptionsHasTitleBack } from '@/utils'

export default function GroupMemberRecordsScreen() {
  const params = useLocalSearchParams()
  const groupId = paramText(params.groupId)
  const memberId = Number(paramText(params.memberId))
  const memberNameText = paramText(params.memberName) || '群成员'
  const group = {
    id: groupId,
    name: paramText(params.name) || '群聊',
    avatar: paramText(params.avatar),
  }
  const { members } = useGroupMembers(groupId)
  const chatKey = useMemo(() => (groupId ? getChatKey('group', groupId) : ''), [groupId])
  const [records, setRecords] = useState<WSMessage[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!chatKey || !memberId) return
    let cancelled = false
    searchChatMessages(chatKey, { sourceId: memberId, limit: 300 }).then(rows => {
      if (!cancelled) {
        setRecords(rows)
        setLoaded(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [chatKey, memberId])

  return (
    <>
      <Stack.Screen options={{ ...screenOptionsHasTitleBack, title: '按群成员查找' }} />
      <ScrollView className="flex-1 bg-white">
        {records.length ? (
          records.map(message => (
            <ChatRecordRow
              key={message.id}
              message={message}
              name={memberNameText}
              avatar={memberAvatar(members, message.source) || paramText(params.memberAvatar)}
              onPress={() => openGroupRecord(group, message)}
            />
          ))
        ) : loaded ? (
          <Text className="mt-16 text-center text-[#b2b2b2]">没有找到相关记录</Text>
        ) : null}
      </ScrollView>
    </>
  )
}
