import { FlashList } from '@shopify/flash-list'
import { Stack, useRouter } from 'expo-router'
import { use, useEffect, useMemo, useRef, useState } from 'react'
import { Image } from 'expo-image'
import { TouchableOpacity, View, Text, Animated, ScrollView } from 'react-native'
import Swipeable from 'react-native-gesture-handler/Swipeable'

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
  const swipeableRefs = useRef(new Map()).current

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
    {
      icon: exportPng,
      text: '邀请好友',
      onPress: () => {},
    },
  ]
  const [messagelist, seMessageList] = useState([
    {
      avatar: '',
      label: '好友',
      message: '你好，弟兄！我想问一下灯光控台的操作问题你有空没有吗？',
      messageNum: 1,
      isTop: false,
      isNotice: true,
      tm: '昨天 下午 5:05',
    },
    {
      avatar: '',
      label: '维他奶',
      message: '你好，弟兄！我想问一下灯光控台的操作问题你有空没有吗？',
      messageNum: 11,
      isTop: false,
      isNotice: false,
      tm: '昨天 下午 5:05',
    },
    {
      avatar: '',
      label: '灯光组',
      message: '你好，弟兄！我想问一下灯光控台的操作问题你有空没有吗？',
      messageNum: 11,
      isTop: true,
      isNotice: false,
      tm: '昨天 下午 5:05',
    },
  ])
  // 对消息列表进行排序，置顶的消息始终在前面
  const sortedMessageList = useMemo(() => {
    // console.log('sortedMessageList', messagelist)
    return [...messagelist].sort((a, b) => {
      // isTop为true的项排在前面
      if (a.isTop && !b.isTop) return -1
      if (!a.isTop && b.isTop) return 1
      return 0 // 保持原有顺序
    })
  }, [messagelist])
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
  const toggleNoticeStatus = (index: number) => {
    seMessageList(prevList => {
      const newList = [...prevList]
      newList[index] = {
        ...newList[index],
        isNotice: !newList[index].isNotice,
      }
      return newList
    })
  }
  const deleteMessage = (index: number) => {
    seMessageList(prevList => {
      const newList = [...prevList]
      newList.splice(index, 1)
      return newList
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
      <View className="flex-1 bg-[#fafbfc] pt-4">
        <FlashList
          data={sortedMessageList}
          renderItem={({ item, index }) => {
            const originalIndex = messagelist.indexOf(item)
            return (
              <MessageItem
                data={item}
                index={index}
                closeAllSwipeables={closeAllSwipeables}
                setSwipeableRef={setSwipeableRef}
                toggleNoticeStatus={() => toggleNoticeStatus(originalIndex)}
                deleteMessage={() => deleteMessage(originalIndex)}
              />
            )
          }}
        />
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
const MessageItem = ({
  data,
  index,
  closeAllSwipeables,
  setSwipeableRef,
  toggleNoticeStatus,
  deleteMessage,
}: any) => {
  const swipeableRef = useRef(null)

  useEffect(() => {
    setSwipeableRef(index, swipeableRef.current)
  }, [])

  const renderRightActions = (
    progress: Animated.AnimatedInterpolation<number>,
    dragX: Animated.AnimatedInterpolation<number>
  ) => {
    const trans = dragX.interpolate({
      inputRange: [-140, 0],
      outputRange: [0, 140],
      extrapolate: 'clamp',
    })

    const opacity = progress.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0, 0.7, 1],
      extrapolate: 'clamp',
    })

    return (
      <Animated.View
        className="flex-row h-full"
        style={{ transform: [{ translateX: trans }], opacity }}
      >
        {!data.isNotice && (
          <TouchableOpacity
            className="bg-[#1677FF]  items-center justify-end"
            style={{ width: 70 }}
            onPress={() => {
              // 关闭通知的逻辑
              console.log('开启通知')
              toggleNoticeStatus()
              swipeableRef.current?.close()
            }}
          >
            <Image
              className="mb-2"
              style={{ width: 24, height: 24, tintColor: '#FFFFFF' }}
              source={require('@/assets/icons/bell_open.png')}
            />
            <Text className="text-white font-medium text-xs mb-2">开启通知</Text>
          </TouchableOpacity>
        )}
        {data.isNotice && (
          <TouchableOpacity
            className="bg-[#9A9A9A]  items-center justify-end"
            style={{ width: 70 }}
            onPress={() => {
              // 关闭通知的逻辑
              console.log('关闭通知')
              toggleNoticeStatus()
              swipeableRef.current?.close()
            }}
          >
            <Image
              className="mb-2"
              style={{ width: 24, height: 24, tintColor: '#FFFFFF' }}
              source={require('@/assets/icons/bell_close.png')}
            />
            <Text className="text-white font-medium text-xs mb-2">关闭通知</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          className="bg-[#FF3343] items-center justify-end"
          style={{ width: 70 }}
          onPress={() => {
            // 删除对话的逻辑
            console.log('删除对话')
            deleteMessage()
            swipeableRef.current?.close()
          }}
        >
          <Image
            className="mb-2"
            style={{ width: 24, height: 24, tintColor: '#FFFFFF' }}
            source={require('@/assets/icons/icon_delete.png')}
          />
          <Text className="text-white font-medium text-xs mb-2">删除对话</Text>
        </TouchableOpacity>
      </Animated.View>
    )
  }

  const handleSwipeableWillOpen = () => {
    closeAllSwipeables(index)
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
      <TouchableOpacity className="flex flex-row px-4 items-center bg-white" onPress={() => {}}>
        <Image
          className="rounded-lg my-2 "
          style={{ width: 44, height: 44 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={data.avatar || `chat-${data.id || data.label}`}
          source={
            data.avatar
              ? { uri: data.avatar, width: 88, height: 88 }
              : require('@/assets/images/friends.png')
          }
        />
        <View
          className="flex-row  ml-2 border-b border-[#000]/5  flex-1 py-2 flex-wrap "
          style={{
            height: 68,
          }}
        >
          <View className="flex-row justify-between w-full">
            <Text className="text-base font-medium text-[#333]">{data.label || '未知群组'}</Text>
            <Text className="text-xs text-[#333] ">{data.tm || ''}</Text>
          </View>
          <View className="w-full mt-1 flex-row items-center">
            <Text numberOfLines={1} ellipsizeMode="tail" className="flex-1 text-[#999]">
              {data.message}
            </Text>
            {!data.isNotice && (
              <Image
                className="ml-1"
                style={{ width: 18, height: 18, tintColor: '#999999' }}
                source={require('@/assets/icons/bell_close.png')}
              />
            )}

            {data.messageNum > 0 && (
              <View
                className="rounded-full bg-[#1677FF] items-center justify-center ml-1"
                style={{ width: 18, height: 18 }}
              >
                <Text className="text-white text-xs">{data.messageNum}</Text>
              </View>
            )}
          </View>
        </View>
        {data.isTop && (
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
