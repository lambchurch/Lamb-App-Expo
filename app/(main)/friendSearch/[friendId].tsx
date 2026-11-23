import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { ChatRecordRow, openFriendRecord, paramText } from '@/components/chat/groupRecord'
import Icons from '@/components/common/Icons'
import { useDebounce, useUserInfo } from '@/hooks'
import { searchChatMessages } from '@/services/chat-db'
import { getChatKey } from '@/services/chat-key'
import { WSMessage } from '@/types/message'

const CATEGORIES = [
  { key: 'date', label: '日期' },
  { key: 'media', label: '图片与视频' },
  { key: 'files', label: '文件' },
] as const

export default function FriendSearchScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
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
  const selfAvatar = userInfo?.avatar || ''
  const [keyword, setKeyword] = useState('')
  const debounced = useDebounce(keyword, 200)
  const [results, setResults] = useState<WSMessage[]>([])
  const [loadedKeyword, setLoadedKeyword] = useState('')
  const chatKey = useMemo(
    () => (friendId && selfId ? getChatKey('member', friendId, selfId) : ''),
    [friendId, selfId]
  )
  const searching = Boolean(keyword.trim())

  useEffect(() => {
    const text = String(debounced || '').trim()
    if (!chatKey || !text) {
      setResults([])
      return
    }
    let cancelled = false
    searchChatMessages(chatKey, { keyword: text, ctypes: ['text', 'file'], limit: 100 }).then(
      rows => {
        if (!cancelled) {
          setResults(rows)
          setLoadedKeyword(text)
        }
      }
    )
    return () => {
      cancelled = true
    }
  }, [chatKey, debounced])

  const openCategory = (key: (typeof CATEGORIES)[number]['key']) => {
    const pathname =
      key === 'date'
        ? `/friendSearch/calendar/${friendId}`
        : key === 'media'
          ? `/friendSearch/media/${friendId}`
          : `/friendSearch/files/${friendId}`
    router.push({
      pathname,
      params: { displayName: friend.name, avatar: friend.avatar },
    })
  }

  const senderName = (message: WSMessage) =>
    selfId && String(message.source) === selfId ? selfName : friend.name
  const senderAvatar = (message: WSMessage) =>
    selfId && String(message.source) === selfId ? selfAvatar : friend.avatar

  return (
    <View className="flex-1 bg-[#EDEDED]" style={{ paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-row items-center px-3 pb-2">
        <View className="h-9 flex-1 flex-row items-center rounded-lg bg-white px-2">
          <Icons.EvilIcons name="search" size={22} color="#b2b2b2" />
          <TextInput
            autoFocus
            value={keyword}
            onChangeText={setKeyword}
            placeholder="搜索"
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
        <Pressable onPress={() => router.back()} className="ml-3 py-1" hitSlop={8}>
          <Text className="text-base text-[#576b95]">取消</Text>
        </Pressable>
      </View>
      {searching ? (
        <ScrollView className="flex-1 bg-white" keyboardShouldPersistTaps="handled">
          {results.length ? (
            results.map(message => (
              <ChatRecordRow
                key={message.id}
                message={message}
                name={senderName(message)}
                avatar={senderAvatar(message)}
                onPress={() => openFriendRecord(friend, message)}
              />
            ))
          ) : loadedKeyword === keyword.trim() ? (
            <Text className="mt-16 text-center text-[#b2b2b2]">没有找到相关记录</Text>
          ) : null}
        </ScrollView>
      ) : (
        <View>
          <Text className="mb-8 mt-10 text-center text-[#b2b2b2]">快速搜索聊天内容</Text>
          <View className="flex-row flex-wrap items-center justify-center px-6">
            {CATEGORIES.map((item, index) => (
              <View key={item.key} className="mb-3 flex-row items-center">
                {index > 0 ? <View className="mx-4 h-3.5 w-px bg-[#d8d8d8]" /> : null}
                <Pressable onPress={() => openCategory(item.key)} hitSlop={8}>
                  <Text className="text-base text-[#576b95]">{item.label}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  )
}
