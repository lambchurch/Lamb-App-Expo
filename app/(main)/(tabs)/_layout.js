import { FontAwesome, Entypo, MaterialIcons, Feather } from '@expo/vector-icons'
import { Tabs } from 'expo-router'
import { Image } from 'react-native'

export default function TabsLayout() {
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
