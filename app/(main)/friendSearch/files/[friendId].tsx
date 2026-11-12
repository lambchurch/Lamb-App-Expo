import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native'

import { formatRecordTime, openFriendRecord, paramText } from '@/components/chat/groupRecord'
import Icons from '@/components/common/Icons'
import { useDebounce, useUserInfo } from '@/hooks'
import { searchChatMessages } from '@/services/chat-db'
import { getChatKey } from '@/services/chat-key'
import { WSMessage } from '@/types/message'
import { screenOptionsHasTitleBack } from '@/utils'

const FILE_BADGE: Record<string, { label: string; bg: string }> = {
  pdf: { label: 'PDF', bg: '#E64340' },
  doc: { label: 'DOC', bg: '#2B7DE9' },
  docx: { label: 'W', bg: '#2B7DE9' },
  xls: { label: 'XLS', bg: '#1A9E5C' },
  xlsx: { label: 'X', bg: '#1A9E5C' },
  ppt: { label: 'PPT', bg: '#E67E22' },
  pptx: { label: 'P', bg: '#E67E22' },
  zip: { label: 'ZIP', bg: '#8E6B3A' },
  rar: { label: 'RAR', bg: '#8E6B3A' },
  '7z': { label: '7Z', bg: '#8E6B3A' },
  txt: { label: 'TXT', bg: '#8C8C8C' },
}

function formatFileSize(bytes?: number) {
  if (!bytes || bytes < 0) return ''
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`
}

function fileBadge(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  return FILE_BADGE[ext] || { label: ext.slice(0, 4).toUpperCase() || 'FILE', bg: '#B0B0B0' }
}

export default function FriendSearchFilesScreen() {
  const params = useLocalSearchParams()
  const friendId = paramText(params.friendId)
  const friend = {
    id: friendId,
    name: paramText(params.displayName) || '好友',
    avatar: paramText(params.avatar),
  }
  const { userInfo } = useUserInfo()
  const selfId = String(userInfo?.userId ?? '')
  const selfName = userInfo?.displayName || '我'
  const [keyword, setKeyword] = useState('')
  const debounced = useDebounce(keyword, 200)
  const [records, setRecords] = useState<WSMessage[]>([])
  const [loadedKeyword, setLoadedKeyword] = useState('')
  const chatKey = useMemo(
    () => (friendId && selfId ? getChatKey('member', friendId, selfId) : ''),
    [friendId, selfId]
  )

  useEffect(() => {
    if (!chatKey) return
    const text = String(debounced || '').trim()
    let cancelled = false
    searchChatMessages(chatKey, { keyword: text, ctypes: ['file'], limit: 300 }).then(rows => {
      if (!cancelled) {
        setRecords(rows)
        setLoadedKeyword(text)
      }
    })
    return () => {
      cancelled = true
    }
  }, [chatKey, debounced])

  const searching = Boolean(keyword.trim())
  const ready = loadedKeyword === keyword.trim()

  return (
    <>
      <Stack.Screen options={{ ...screenOptionsHasTitleBack, title: '文件' }} />
      <View className="flex-1 bg-white">
        <View className="px-4 py-2">
          <View className="h-9 flex-row items-center rounded-lg bg-[#F5F5F5] px-2">
            <Icons.EvilIcons name="search" size={22} color="#b2b2b2" />
            <TextInput
              value={keyword}
              onChangeText={setKeyword}
              placeholder="搜索文件"
              placeholderTextColor="#b2b2b2"
              className="ml-1 h-full flex-1 text-[16px] text-[#111]"
              style={
                Platform.OS === 'android'
                  ? { paddingVertical: 0, textAlignVertical: 'center', includeFontPadding: false }
                  : { paddingVertical: 0 }
              }
              returnKeyType="search"
            />
          </View>
        </View>
        <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
          {records.length ? (
            records.map(message => {
              const name = message.file?.name || '未命名文件'
              const badge = fileBadge(name)
              const sender = selfId && String(message.source) === selfId ? selfName : friend.name
              const meta = [formatFileSize(message.file?.size), sender].filter(Boolean).join('  ')
              return (
                <Pressable
                  key={message.id}
                  onPress={() => openFriendRecord(friend, message)}
                  className="flex-row items-center px-4"
                >
                  <View
                    className="h-11 w-11 items-center justify-center rounded-md"
                    style={{ backgroundColor: badge.bg }}
                  >
                    <Text className="text-[11px] font-semibold text-white">{badge.label}</Text>
                  </View>
                  <View className="ml-3 flex-1 border-b border-[#000]/5 py-3">
                    <View className="flex-row items-center justify-between">
                      <Text className="flex-1 text-[16px] text-[#111]" numberOfLines={1}>
                        {name}
                      </Text>
                      <Text className="ml-3 text-xs text-[#b2b2b2]">
                        {formatRecordTime(message.createdAt)}
                      </Text>
                    </View>
                    {meta ? (
                      <Text className="mt-1 text-[13px] text-[#888]" numberOfLines={1}>
                        {meta}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              )
            })
          ) : ready ? (
            <Text className="mt-16 text-center text-[#b2b2b2]">
              {searching ? '没有找到相关文件' : '暂无文件'}
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </>
  )
}
