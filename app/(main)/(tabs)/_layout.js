import { FontAwesome, Entypo, MaterialIcons, Feather } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { Tabs } from 'expo-router'
import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAddFriendsInfo, useAppSelector } from '@/hooks'

const FONT_SCALE_CAP = 1.6

export default function TabsLayout() {
  const { fontScale } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const scale = Math.min(fontScale, FONT_SCALE_CAP)
  const iconSize = Math.round(26 * scale)
  const labelSize = Math.round(11 * scale)
  const barHeight = Math.round(49 * scale) + insets.bottom
  const tabIcon = source =>
    function TabIcon({ color }) {
      return (
        <Image source={source} style={{ width: iconSize, height: iconSize, tintColor: color }} />
      )
    }
  const unreadTotal = useAppSelector(state =>
    (state.messages?.conversationPreviews || []).reduce((sum, item) => {
      if (item?.muted) return sum
      return sum + (Number(item?.unread) || 0)
    }, 0)
  )
  const { addFriendsList } = useAddFriendsInfo()
  const friendRequestCount = Array.isArray(addFriendsList?.data?.items)
    ? addFriendsList.data.items.length
    : 0
  const badge = count => (count > 0 ? (count > 99 ? '99+' : count) : undefined)

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#1677FF',
        tabBarAllowFontScaling: false,
        tabBarLabelStyle: { fontSize: labelSize },
        tabBarBadgeStyle: {
          backgroundColor: '#FF3343',
          fontSize: Math.round(12 * scale),
        },
        tabBarStyle: {
          height: barHeight,
          paddingTop: Math.round(4 * scale),
          paddingBottom: insets.bottom,
        },
      }}
    >
      <Tabs.Screen
        name="message"
        options={{
          title: '消息',
          tabBarBadge: badge(unreadTotal),
          tabBarIcon: tabIcon(require('@/assets/icons/message.png')),
        }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: '好友',
          tabBarBadge: badge(friendRequestCount),
          tabBarIcon: tabIcon(require('@/assets/icons/friends.png')),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: '发现',
          tabBarIcon: tabIcon(require('@/assets/icons/explore.png')),
        }}
      />
      <Tabs.Screen
        name="my"
        options={{
          title: '我的',
          tabBarIcon: tabIcon(require('@/assets/icons/my.png')),
        }}
      />
    </Tabs>
  )
}
