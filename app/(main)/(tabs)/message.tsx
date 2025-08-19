import { Stack, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Image, TouchableOpacity, View, Text, Animated } from 'react-native'

import exportPng from '@/assets/icons/export.png'
import fluentPeople from '@/assets/icons/fluent_people.png'
import ionPeople from '@/assets/icons/ion_people.png'
import scan from '@/assets/icons/scan.png'
import { Icons, LoginBtn, Search, ShowWrapper } from '@/components'
import { screenOptionsHasTitle } from '@/utils'

export default function StartScreen() {
  const router = useRouter()
  const [menuShow, setMenuShow] = useState(false)
  const fadeAnim = useRef(new Animated.Value(0)).current
  const scaleAnim = useRef(new Animated.Value(0.8)).current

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
  }, [menuShow])
  const menulist = [
    {
      icon: fluentPeople,
      text: '发起群聊',
      onPress: () => {},
    },
    {
      icon: ionPeople,
      text: '添加好友',
      onPress: () => {},
    },
    {
      icon: scan,
      text: '扫一扫',
      onPress: () => {},
    },
    {
      icon: exportPng,
      text: '邀请好友',
      onPress: () => {},
    },
  ]
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '消息',
        }}
      />
      <View className="flex flex-row pl-4 pr-2 bg-white">
        <View className="flex-1 mr-2">
          <Search className="flex-1" onPress={() => router.push('/search')} />
        </View>
        <View className="w-8 h-8 bg-[#1677FF] justify-center items-center rounded-lg">
          <TouchableOpacity onPress={() => setMenuShow(true)}>
            <Icons.Ionicons name="add-sharp" size={24} className="icon text-[#fff]" />
          </TouchableOpacity>
        </View>
      </View>
      {menuShow && (
        <TouchableOpacity
          className="absolute top-0 left-0 w-full h-full "
          activeOpacity={1}
          onPress={() => setMenuShow(false)}
        >
          <Animated.View
            className="h-36 w-28 bg-[#1677FF] absolute right-2 top-14 rounded-xl p-3 justify-between top-0"
            style={{
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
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
                  <View className="h-6 flex-row items-center">
                    <Image
                      source={item.icon} // 静态资源路径
                      style={{ width: 16, height: 16 }}
                    />
                    <Text className="text-white text-sm ml-2 font-semibold">{item.text}</Text>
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
