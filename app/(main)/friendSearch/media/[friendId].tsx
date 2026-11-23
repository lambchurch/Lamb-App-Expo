import { Image } from 'expo-image'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Dimensions, Pressable, ScrollView, Text, View } from 'react-native'

import { openFriendRecord, paramText } from '@/components/chat/groupRecord'
import Icons from '@/components/common/Icons'
import { useAppSelector, useUserInfo } from '@/hooks'
import { searchChatMessages } from '@/services/chat-db'
import { getChatKey } from '@/services/chat-key'
import { WSMessage, parseVideoCover } from '@/types/message'
import { screenOptionsHasTitleBack } from '@/utils'

const GAP = 2
const SIZE = Math.floor((Dimensions.get('window').width - GAP * 2) / 3)

function isVideo(message: WSMessage) {
  const media = message.media
  if (!media) return false
  if (media.type === 'video') return true
  return /\.(mp4|mov|m4v|webm|avi|mkv)(\?|#|$)/i.test(
    media.original || media.hd || media.thumbnail || ''
  )
}

function thumbUri(message: WSMessage) {
  const media = message.media
  if (!media) return ''
  if (isVideo(message)) return parseVideoCover(message.extra) || ''
  return media.thumbnail || media.hd || media.original || ''
}

function startOfWeek(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay())
  return Math.floor(start.getTime() / 1000)
}

export default function FriendSearchMediaScreen() {
  const params = useLocalSearchParams()
  const friendId = paramText(params.friendId)
  const friend = {
    id: friendId,
    name: paramText(params.displayName) || '好友',
    avatar: paramText(params.avatar),
  }
  const { userInfo } = useUserInfo()
  const selfId = String(userInfo?.userId ?? '')
  const token = useAppSelector((state: any) => state.user.token)
  const chatKey = useMemo(
    () => (friendId && selfId ? getChatKey('member', friendId, selfId) : ''),
    [friendId, selfId]
  )
  const [records, setRecords] = useState<WSMessage[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!chatKey) return
    let cancelled = false
    searchChatMessages(chatKey, { ctypes: ['media'], limit: 500 }).then(rows => {
      if (!cancelled) {
        setRecords(rows)
        setLoaded(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [chatKey])

  const sections = useMemo(() => {
    const weekStart = startOfWeek(new Date())
    const thisWeek: WSMessage[] = []
    const months = new Map<string, WSMessage[]>()
    records.forEach(message => {
      const seconds =
        message.createdAt > 1e12 ? Math.floor(message.createdAt / 1000) : message.createdAt
      if (seconds >= weekStart) {
        thisWeek.push(message)
        return
      }
      const date = new Date(seconds * 1000)
      const title = `${date.getFullYear()}年${date.getMonth() + 1}月`
      const list = months.get(title) || []
      list.push(message)
      months.set(title, list)
    })
    const result: { title: string; items: WSMessage[] }[] = []
    if (thisWeek.length) result.push({ title: '本周', items: thisWeek })
    Array.from(months.entries()).forEach(([title, items]) => result.push({ title, items }))
    return result
  }, [records])

  return (
    <>
      <Stack.Screen options={{ ...screenOptionsHasTitleBack, title: '图片与视频' }} />
      <ScrollView className="flex-1 bg-black">
        {sections.length ? (
          sections.map(section => (
            <View key={section.title} className="mb-3">
              <Text className="px-3 py-3 text-base font-medium text-white">{section.title}</Text>
              <View className="flex-row flex-wrap" style={{ gap: GAP }}>
                {section.items.map(message => {
                  const uri = thumbUri(message)
                  const video = isVideo(message)
                  return (
                    <Pressable
                      key={message.id}
                      onPress={() => openFriendRecord(friend, message)}
                      style={{ width: SIZE, height: SIZE }}
                    >
                      {uri ? (
                        <Image
                          source={{
                            uri,
                            headers: token ? { 'X-Token': String(token) } : undefined,
                          }}
                          style={{ width: SIZE, height: SIZE, backgroundColor: '#222' }}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                        />
                      ) : (
                        <View style={{ width: SIZE, height: SIZE, backgroundColor: '#222' }} />
                      )}
                      {video ? (
                        <View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            top: 0,
                            bottom: 0,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icons.Ionicons name="play" size={22} color="#fff" />
                        </View>
                      ) : null}
                    </Pressable>
                  )
                })}
              </View>
            </View>
          ))
        ) : loaded ? (
          <Text className="mt-16 text-center text-[#888]">暂无图片与视频</Text>
        ) : null}
      </ScrollView>
    </>
  )
}
