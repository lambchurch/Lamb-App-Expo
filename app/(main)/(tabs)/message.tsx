import { FlashList } from '@shopify/flash-list'
import dayjs from 'dayjs'
import { Image } from 'expo-image'
import { Stack, useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TouchableOpacity, View, Text, Animated, useWindowDimensions } from 'react-native'
import Swipeable from 'react-native-gesture-handler/Swipeable'

import exportPng from '@/assets/icons/export.png'
import fluentPeople from '@/assets/icons/fluent_people.png'
import ionPeople from '@/assets/icons/ion_people.png'
import scan from '@/assets/icons/scan.png'
import { Icons, Search } from '@/components'
import { useAppDispatch, useAppSelector, useUserInfo, useVerify } from '@/hooks'
import { useGetFriendsListQuery, useGetGroupListQuery } from '@/services'
import { Conversation } from '@/services/chat-db'
import { switchChatDatabase } from '@/services/db'
import {
  loadConversationPreviews,
  removeConversation,
  toggleConversationMuted,
  toggleConversationPinned,
} from '@/store/slices/messages.slice'
import { screenOptionsHasTitle } from '@/utils'

function formatConversationTime(ts: number) {
  if (!ts) return ''
  const t = dayjs(ts * 1000)
  const now = dayjs()
  if (t.isSame(now, 'day')) return t.format('HH:mm')
  if (t.isSame(now.subtract(1, 'day'), 'day')) return '昨天'
  if (t.isSame(now, 'year')) return t.format('MM-DD')
  return t.format('YYYY-MM-DD')
}

export default function StartScreen() {
  const router = useRouter()
  const { fontScale } = useWindowDimensions()
  const fontScaleCap = Math.min(fontScale, 1.6)
  const dispatch = useAppDispatch()
  const conversationPreviews = useAppSelector(
    (state: any) => state.messages?.conversationPreviews ?? []
  ) as Conversation[]
  const previewGen = useAppSelector((state: any) => state.messages?.previewGen ?? 0)
  const historyReady = useAppSelector((state: any) => state.messages?.historyReady ?? false)
  const listRef = useRef<FlashList<Conversation>>(null)
  const isVerify = useVerify()
  const { userInfo } = useUserInfo()
  const selfId = userInfo?.userId
  useGetFriendsListQuery(undefined, { skip: !isVerify })
  useGetGroupListQuery(undefined, { skip: !isVerify })
  const [menuShow, setMenuShow] = useState(false)
  const fadeAnim = useRef(new Animated.Value(0)).current
  const scaleAnim = useRef(new Animated.Value(0.8)).current
  const swipeableRefs = useRef(new Map()).current

  const listData = useMemo(
    () =>
      conversationPreviews
        .filter(
          item =>
            !(item.dtype === 'member' && selfId != null && Number(item.peerId) === Number(selfId))
        )
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
          return (b.lastTime || 0) - (a.lastTime || 0)
        }),
    [conversationPreviews, selfId]
  )

  useFocusEffect(
    useCallback(() => {
      if (selfId == null) return
      let cancelled = false
      ;(async () => {
        try {
          await switchChatDatabase(selfId)
          if (cancelled) return
          await dispatch(loadConversationPreviews()).unwrap()
        } catch (err) {
          __DEV__ && console.warn('[chat] load previews failed', err)
        }
        if (cancelled) return
        requestAnimationFrame(() => {
          listRef.current?.scrollToOffset({ offset: 0, animated: false })
        })
      })()
      return () => {
        cancelled = true
      }
    }, [dispatch, selfId])
  )

  useEffect(() => {
    if (menuShow) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          speed: 10,
          bounciness: 6,
          useNativeDriver: true,
        }),
      ]).start()
    } else {
      fadeAnim.setValue(0)
      scaleAnim.setValue(0.8)
    }
  }, [menuShow, fadeAnim, scaleAnim])
  const menulist = [
    {
      icon: fluentPeople,
      text: '发起群聊',
      onPress: () => {
        router.push('/createGroup')
      },
    },
    {
      icon: ionPeople,
      text: '添加好友',
      onPress: () => {
        router.push(`/addFriendSearch`)
      },
    },
    {
      icon: scan,
      text: '扫一扫',
      onPress: () => {
        router.push('/scanner')
      },
    },
    // {
    //   icon: exportPng,
    //   text: '邀请好友',
    //   onPress: () => {},
    // },
  ]
  const closeAllSwipeables = (exceptKey: string) => {
    swipeableRefs.forEach((ref, key) => {
      if (key !== exceptKey) {
        ref?.close()
      }
    })
  }

  const setSwipeableRef = (key: string, ref: any) => {
    swipeableRefs.set(key, ref)
  }

  const openConversation = (item: Conversation) => {
    if (item.dtype === 'group') {
      router.push({
        pathname: `/chats/groups/${item.peerId}`,
        params: {
          name: item.name || '群聊',
          avatar: item.avatar || '',
        },
      })
      return
    }
    router.push({
      pathname: `/chats/friends/${item.peerId}`,
      params: {
        displayName: item.name || '好友',
        avatar: item.avatar || '',
      },
    })
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '消息',
        }}
      />

      <View className="flex-row items-center bg-white py-2 pl-4 pr-2">
        <View className="mr-2 flex-1">
          <Search onPress={() => router.push('/search')} />
        </View>
        <TouchableOpacity
          className="h-9 w-9 items-center justify-center rounded-lg bg-[#1677FF]"
          onPress={() => setMenuShow(true)}
        >
          <Icons.Ionicons name="add-sharp" size={24} color="#fff" />
        </TouchableOpacity>
      </View>
      <View className="flex-1 bg-[#fafbfc] pt-4">
        <FlashList
          ref={listRef}
          data={listData}
          extraData={previewGen}
          estimatedItemSize={68}
          keyExtractor={item => item.chatKey}
          ListEmptyComponent={
            <View className="items-center py-16">
              <Text className="text-[#999]">{historyReady ? '暂无消息' : '加载中...'}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <MessageItem
              data={item}
              closeAllSwipeables={closeAllSwipeables}
              setSwipeableRef={setSwipeableRef}
              onPress={() => openConversation(item)}
              onTogglePinned={() => dispatch(toggleConversationPinned(item.chatKey))}
              onToggleMuted={() => dispatch(toggleConversationMuted(item.chatKey))}
              onDelete={() => dispatch(removeConversation(item.chatKey))}
            />
          )}
        />
      </View>
      {menuShow && (
        <TouchableOpacity
          className="absolute top-0 left-0 w-full h-full "
          activeOpacity={1}
          onPress={() => setMenuShow(false)}
        >
          <Animated.View
            className="absolute right-2 top-14 rounded-xl bg-[#1677FF]"
            style={{
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
              alignSelf: 'flex-end',
              paddingVertical: Math.round(8 * fontScaleCap),
              paddingHorizontal: Math.round(12 * fontScaleCap),
              borderRadius: Math.round(12 * fontScaleCap),
            }}
          >
            {menulist.map(item => {
              return (
                <TouchableOpacity
                  key={item.text}
                  onPress={() => {
                    item.onPress()
                    setMenuShow(false)
                  }}
                >
                  <View
                    className="flex-row items-center"
                    style={{
                      minHeight: Math.round(28 * fontScaleCap),
                      paddingVertical: Math.round(4 * fontScaleCap),
                    }}
                  >
                    <Image
                      source={item.icon}
                      style={{
                        width: Math.round(16 * fontScaleCap),
                        height: Math.round(16 * fontScaleCap),
                      }}
                    />
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      style={{
                        marginLeft: Math.round(8 * fontScaleCap),
                        fontSize: Math.round(14 * fontScaleCap),
                        lineHeight: Math.round(20 * fontScaleCap),
                        fontWeight: '600',
                        color: '#fff',
                      }}
                    >
                      {item.text}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            })}
          </Animated.View>
        </TouchableOpacity>
      )}
    </>
  )
}
const MessageItem = ({
  data,
  closeAllSwipeables,
  setSwipeableRef,
  onPress,
  onTogglePinned,
  onToggleMuted,
  onDelete,
}: {
  data: Conversation
  closeAllSwipeables: (key: string) => void
  setSwipeableRef: (key: string, ref: any) => void
  onPress: () => void
  onTogglePinned: () => void
  onToggleMuted: () => void
  onDelete: () => void
}) => {
  const swipeableRef = useRef(null)

  useEffect(() => {
    setSwipeableRef(data.chatKey, swipeableRef.current)
  }, [data.chatKey, setSwipeableRef])

  const renderRightActions = (
    progress: Animated.AnimatedInterpolation<number>,
    dragX: Animated.AnimatedInterpolation<number>
  ) => {
    const trans = dragX.interpolate({
      inputRange: [-264, 0],
      outputRange: [0, 264],
      extrapolate: 'clamp',
    })

    const opacity = progress.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0, 0.7, 1],
    })

    return (
      <Animated.View
        className="flex-row h-full"
        style={{ transform: [{ translateX: trans }], opacity }}
      >
        <TouchableOpacity
          className="items-center justify-center bg-[#FF9500] px-1"
          style={{ width: 88 }}
          onPress={() => {
            onTogglePinned()
            swipeableRef.current?.close()
          }}
        >
          <Icons.Ionicons
            name={data.pinned ? 'pin-outline' : 'pin'}
            size={24}
            color="#FFFFFF"
            style={{ marginBottom: 8 }}
          />
          <Text className="mt-1 text-center text-xs font-medium text-white" numberOfLines={1}>
            {data.pinned ? '取消置顶' : '置顶'}
          </Text>
        </TouchableOpacity>
        {!data.muted && (
          <TouchableOpacity
            className="items-center justify-center bg-[#9A9A9A] px-1"
            style={{ width: 88 }}
            onPress={() => {
              onToggleMuted()
              swipeableRef.current?.close()
            }}
          >
            <Image
              style={{ width: 24, height: 24, tintColor: '#FFFFFF' }}
              source={require('@/assets/icons/bell_close.png')}
            />
            <Text className="mt-1 text-center text-xs font-medium text-white" numberOfLines={1}>
              关闭通知
            </Text>
          </TouchableOpacity>
        )}
        {data.muted && (
          <TouchableOpacity
            className="items-center justify-center bg-[#1677FF] px-1"
            style={{ width: 88 }}
            onPress={() => {
              onToggleMuted()
              swipeableRef.current?.close()
            }}
          >
            <Image
              style={{ width: 24, height: 24, tintColor: '#FFFFFF' }}
              source={require('@/assets/icons/bell_open.png')}
            />
            <Text className="mt-1 text-center text-xs font-medium text-white" numberOfLines={1}>
              开启通知
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          className="items-center justify-center bg-[#FF3343] px-1"
          style={{ width: 88 }}
          onPress={() => {
            onDelete()
            swipeableRef.current?.close()
          }}
        >
          <Image
            style={{ width: 24, height: 24, tintColor: '#FFFFFF' }}
            source={require('@/assets/icons/icon_delete.png')}
          />
          <Text className="mt-1 text-center text-xs font-medium text-white" numberOfLines={1}>
            删除对话
          </Text>
        </TouchableOpacity>
      </Animated.View>
    )
  }

  const handleSwipeableWillOpen = () => {
    closeAllSwipeables(data.chatKey)
  }

  return (
    <Swipeable
      ref={swipeableRef}
      friction={1.2}
      enableTrackpadTwoFingerGesture
      rightThreshold={40}
      renderRightActions={renderRightActions}
      containerStyle={{
        overflow: 'hidden',
      }}
      onSwipeableWillOpen={handleSwipeableWillOpen}
    >
      <TouchableOpacity className="flex-row items-center bg-white px-4" onPress={onPress}>
        <Image
          className="my-3 rounded-lg"
          style={{ width: 48, height: 48 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={data.avatar || `chat-${data.chatKey}`}
          source={
            data.avatar
              ? { uri: data.avatar, width: 88, height: 88 }
              : require('@/assets/images/friends.png')
          }
        />
        <View className="ml-3 min-h-[68px] flex-1 justify-center border-b border-[#000]/5 py-3">
          <View className="flex-row items-center">
            <Text className="flex-1 text-base font-medium text-[#333]" numberOfLines={1}>
              {data.name || (data.dtype === 'group' ? '群聊' : '好友')}
            </Text>
            <Text className="ml-2 text-xs text-[#333]" numberOfLines={1} style={{ flexShrink: 0 }}>
              {formatConversationTime(data.lastTime)}
            </Text>
          </View>
          <View className="mt-1 flex-row items-center">
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              className={`flex-1 text-[#999] ${data.draft?.trim() ? 'text-base' : ''}`}
            >
              {data.draft?.trim() ? (
                <Text className="text-base">
                  <Text className="text-base" style={{ color: '#FA5151' }}>
                    [草稿]{' '}
                  </Text>
                  {data.draft.replace(/\s+/g, ' ').trim()}
                </Text>
              ) : (
                data.lastMessage
              )}
            </Text>
            {data.muted && (
              <Image
                className="ml-2"
                style={{ width: 18, height: 18, tintColor: '#999999', flexShrink: 0 }}
                source={require('@/assets/icons/bell_close.png')}
              />
            )}

            {data.unread > 0 && (
              <View
                className="ml-2 min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#1677FF] px-1"
                style={{ flexShrink: 0 }}
              >
                <Text className="text-xs text-white">{data.unread > 99 ? '99+' : data.unread}</Text>
              </View>
            )}
          </View>
        </View>
        {data.pinned && (
          <View
            className="absolute left-0 top-0 w-0 h-0  border-r-transparent border-t-[#1677FF]"
            style={{
              borderTopWidth: 20,
              borderRightWidth: 20,
            }}
          />
        )}
      </TouchableOpacity>
    </Swipeable>
  )
}
