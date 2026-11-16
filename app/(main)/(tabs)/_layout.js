import { FontAwesome, Entypo, MaterialIcons, Feather } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { Tabs } from 'expo-router'

import { useAddFriendsInfo, useAppSelector } from '@/hooks'

export default function TabsLayout() {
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
      }}
    >
      <Tabs.Screen
        name="message"
        options={{
          title: '消息',
          tabBarBadge: badge(unreadTotal),
          tabBarBadgeStyle: { backgroundColor: '#FF3343' },
          tabBarIcon: ({ color }) => (
            <Image
              source={require('@/assets/icons/message.png')} // 本地图片
              style={{ width: 26, height: 26, tintColor: color }} // 可染色
            />
          ),
        }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: '好友',
          tabBarBadge: badge(friendRequestCount),
          tabBarBadgeStyle: { backgroundColor: '#FF3343' },
          tabBarIcon: ({ color }) => (
            <Image
              source={require('@/assets/icons/friends.png')} // 本地图片
              style={{ width: 26, height: 26, tintColor: color }} // 可染色
            />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: '发现',
          tabBarIcon: ({ color }) => (
            <Image
              source={require('@/assets/icons/explore.png')} // 本地图片
              style={{ width: 26, height: 26, tintColor: color }} // 可染色
            />
          ),
        }}
      />
      <Tabs.Screen
        name="my"
        options={{
          title: '我的',
          tabBarIcon: ({ color }) => (
            <Image
              source={require('@/assets/icons/my.png')} // 本地图片
              style={{ width: 26, height: 26, tintColor: color }} // 可染色
            />
          ),
        }}
      />
    </Tabs>
  )
}
