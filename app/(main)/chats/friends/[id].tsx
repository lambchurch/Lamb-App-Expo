import { FlashList } from '@shopify/flash-list'
import dayjs from 'dayjs'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { useState, useRef, useMemo } from 'react'
import {
  Image,
  TouchableOpacity,
  View,
  Text,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Keyboard,
} from 'react-native'

import Icons from '@/components/common/Icons'
import { emojis } from '@/components/emojis'
import { screenOptionsHasTitleBack } from '@/utils'
// 模拟聊天数据
const mockMessages = [
  {
    id: '1',
    type: 'text',
    content: '你好，在吗？',
    senderId: 'friend',
    timestamp: dayjs().subtract(5, 'minute').toISOString(),
  },
  {
    id: '2',
    type: 'text',
    content: '在的，有什么事吗？',
    senderId: 'me',
    timestamp: dayjs().subtract(4, 'minute').toISOString(),
  },
  {
    id: '3',
    type: 'text',
    content: '想问一下下周的活动你参加吗？',
    senderId: 'friend',
    timestamp: dayjs().subtract(3, 'minute').toISOString(),
  },
  {
    id: '4',
    type: 'text',
    content: '参加的，已经报名了',
    senderId: 'me',
    timestamp: dayjs().subtract(2, 'minute').toISOString(),
  },
  {
    id: '5',
    type: 'text',
    content: '好的，那到时候见',
    senderId: 'friend',
    timestamp: dayjs().subtract(1, 'minute').toISOString(),
  },
]

export default function ChatScreen() {
  const { id } = useLocalSearchParams()
  const [messages, setMessages] = useState(mockMessages)
  const [inputText, setInputText] = useState('')
  const [showKeyboard, setShowKeyboard] = useState(true)
  const [showEmojiPanel, setShowEmojiPanel] = useState(false)
  const [showMorePanel, setShowMorePanel] = useState(false)
  const [isManuallyDismissKeyboard, setIsManuallyDismissKeyboard] = useState(false)
  const flashListRef = useRef<FlashList<any>>(null)

  // 好友信息（实际应从接口获取）
  const friendInfo = useMemo(
    () => ({
      id: id as string,
      displayName: '特仑苏之名',
      avatar: null,
    }),
    [id]
  )

  const handleSendMessage = () => {
    if (!inputText.trim()) {
      Alert.alert('提示', '请输入消息内容')
      return
    }

    const newMessage = {
      id: Date.now().toString(),
      type: 'text',
      content: inputText.trim(),
      senderId: 'me',
      timestamp: dayjs().toISOString(),
    }

    setMessages(prev => [...prev, newMessage])
    setInputText('')

    setTimeout(() => {
      flashListRef.current?.scrollToEnd({ animated: true })
    }, 100)
  }

  const toggleVoiceInput = () => {
    setShowKeyboard(!showKeyboard)
    setShowEmojiPanel(false)
    setShowMorePanel(false)
  }

  const toggleEmojiPanel = () => {
    if (showEmojiPanel) {
      setShowEmojiPanel(false)
    } else {
      Keyboard.dismiss()
      setIsManuallyDismissKeyboard(true)
      setShowKeyboard(true)
      setShowEmojiPanel(true)
      setShowMorePanel(false)
    }
  }

  const toggleMorePanel = () => {
    if (showMorePanel) {
      setShowMorePanel(false)
    } else {
      Keyboard.dismiss()
      setIsManuallyDismissKeyboard(true)
      setShowKeyboard(true)
      setShowMorePanel(true)
      setShowEmojiPanel(false)
    }
  }

  const handleVoicePress = () => {
    if (showKeyboard) {
      toggleVoiceInput()
    } else {
      setShowKeyboard(true)
      setShowEmojiPanel(false)
      setShowMorePanel(false)
    }
  }

  const handleEmojiSelect = (emoji: string) => {
    setInputText(prev => prev + emoji)
  }

  const handleMoreAction = (action: string) => {
    console.log('Selected action:', action)
    // setShowMorePanel(false)
    switch (action) {
      case 'album':
        Alert.alert('相册', '打开相册功能')
        break
      case 'camera':
        Alert.alert('相机', '打开相机功能')
        break
      case 'file':
        Alert.alert('文件', '打开文件选择')
        break
      case 'voiceCall':
        Alert.alert('语音通话', '发起语音通话')
        break
      case 'live':
        Alert.alert('直播', '发送直播')
        break
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: friendInfo.displayName,
          headerRight: () => (
            <TouchableOpacity className="mr-4" onPress={() => {}}>
              <Icons.Ionicons name="ellipsis-horizontal" size={24} color="#000" />
            </TouchableOpacity>
          ),
        }}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-white"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <View className="flex-1 justify-end">
          <FlashList
            ref={flashListRef}
            data={messages}
            renderItem={({ item }) => (
              <View
                className={`flex-row px-4 py-3 ${item.senderId === 'me' ? 'flex-row-reverse' : ''}`}
              >
                <Image
                  source={
                    item.senderId === 'me'
                      ? require('@/assets/images/user.png')
                      : require('@/assets/images/friends.png')
                  }
                  style={{ width: 40, height: 40 }}
                  className="rounded-lg"
                />

                <View
                  className={`max-w-[70%] mx-3 px-4 py-3 rounded-xl ${
                    item.senderId === 'me' ? 'bg-[#1677FF]' : 'bg-[#F5F5F5]'
                  }`}
                >
                  {item.type === 'text' && (
                    <Text
                      className={`text-base ${
                        item.senderId === 'me' ? 'text-white' : 'text-[#4D4D4C]'
                      }`}
                    >
                      {item.content}
                    </Text>
                  )}
                </View>
              </View>
            )}
            estimatedItemSize={80}
            contentContainerStyle={{
              paddingTop: 10,
              paddingBottom: 10,
            }}
            onContentSizeChange={() => {
              flashListRef.current?.scrollToEnd({ animated: false })
            }}
          />

          <View className="bg-white px-4 py-2 pb-10">
            <View className="flex-row items-center bg-[#f5f5f5] rounded-xl">
              <TouchableOpacity className="p-2" onPress={handleVoicePress}>
                <Image
                  source={
                    showKeyboard
                      ? require('@/assets/images/icon-keyboard.png')
                      : require('@/assets/images/icon-voice.png')
                  }
                  style={{ width: 24, height: 24 }}
                />
              </TouchableOpacity>
              {showKeyboard ? (
                <TextInput
                  className="flex-1 mx-2 px-4 bg-gray-100  rounded-full"
                  placeholder="发消息..."
                  value={inputText}
                  onChangeText={setInputText}
                  multiline={false}
                  maxLength={500}
                  returnKeyType="send"
                  blurOnSubmit={false}
                  onSubmitEditing={handleSendMessage}
                  textAlignVertical="center"
                  style={{
                    minHeight: 44,
                    textAlignVertical: 'center',
                    lineHeight: 20,
                    padding: 0,
                    fontSize: 16,
                  }}
                  onFocus={() => {
                    setIsManuallyDismissKeyboard(false)
                    setShowKeyboard(true)
                    setShowEmojiPanel(false)
                    setShowMorePanel(false)
                  }}
                  onBlur={() => {
                    if (!isManuallyDismissKeyboard) {
                      setShowEmojiPanel(false)
                      setShowMorePanel(false)
                    }
                    setIsManuallyDismissKeyboard(false)
                  }}
                />
              ) : (
                <TouchableOpacity
                  className="flex-1 mx-2 px-4 py-3 bg-gray-100 rounded-full items-center justify-center"
                  onPressIn={() => console.log('开始录音')}
                  onPressOut={() => console.log('结束录音')}
                >
                  <Text className="text-gray-600 text-base font-medium">按住 说话</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity className="p-2" onPress={toggleEmojiPanel}>
                <Image
                  source={require('@/assets/images/icon-smiling.png')}
                  style={{ width: 24, height: 24 }}
                />
              </TouchableOpacity>

              <TouchableOpacity className="p-2" onPress={toggleMorePanel}>
                <Image
                  source={require('@/assets/images/icon-add.png')}
                  style={{ width: 24, height: 24 }}
                />
              </TouchableOpacity>
            </View>

            {showEmojiPanel && (
              <View className="bg-white py-2  mt-1" style={{ maxHeight: 200 }}>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 2 }}
                >
                  <View className="flex-row flex-wrap" style={{ width: '100%' }}>
                    {emojis.map((emoji, index) => (
                      <TouchableOpacity
                        key={index}
                        className="p-2"
                        onPress={() => handleEmojiSelect(emoji)}
                        style={{
                          width: '12.5%',
                          aspectRatio: 1,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text className="text-2xl">{emoji}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}

            {showMorePanel && (
              <View className="bg-white py-6  mt-1" style={{ maxHeight: 200 }}>
                <View className="flex-row flex-wrap justify-space-between">
                  <TouchableOpacity
                    className="items-center mb-4"
                    style={{ width: '25%' }}
                    onPress={() => handleMoreAction('album')}
                  >
                    <View
                      className="  bg-[#F5F5F5] rounded-2xl items-center justify-center mb-2"
                      style={{ width: 60, height: 60 }}
                    >
                      <Image
                        source={require('@/assets/images/icon-images.png')}
                        style={{ width: 28, height: 25 }}
                      />
                    </View>
                    <Text className="text-xs text-[#9B9B9B]">相册</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    className="items-center mb-4"
                    style={{ width: '25%' }}
                    onPress={() => handleMoreAction('camera')}
                  >
                    <View
                      className="  bg-[#F5F5F5] rounded-2xl items-center justify-center mb-2"
                      style={{ width: 60, height: 60 }}
                    >
                      <Image
                        source={require('@/assets/images/icon-camera.png')}
                        style={{ width: 26, height: 26 }}
                      />
                    </View>
                    <Text className="text-xs text-[#9B9B9B]">相机</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    className="items-center mb-4"
                    style={{ width: '25%' }}
                    onPress={() => handleMoreAction('file')}
                  >
                    <View
                      className="  bg-[#F5F5F5] rounded-2xl items-center justify-center mb-2"
                      style={{ width: 60, height: 60 }}
                    >
                      <Image
                        source={require('@/assets/images/icon-folder.png')}
                        style={{ width: 28, height: 25 }}
                      />
                    </View>
                    <Text className="text-xs text-[#9B9B9B]">文件</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    className="items-center mb-4"
                    style={{ width: '25%' }}
                    onPress={() => handleMoreAction('voiceCall')}
                  >
                    <View
                      className="  bg-[#F5F5F5] rounded-2xl items-center justify-center mb-2"
                      style={{ width: 60, height: 60 }}
                    >
                      <Image
                        source={require('@/assets/images/icon-phone.png')}
                        style={{ width: 28, height: 25 }}
                      />
                    </View>
                    <Text className="text-xs text-[#9B9B9B]">语音通话</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    className="items-center mb-4"
                    style={{ width: '25%' }}
                    onPress={() => handleMoreAction('live')}
                  >
                    <View
                      className="  bg-[#F5F5F5] rounded-2xl items-center justify-center mb-2"
                      style={{ width: 60, height: 60 }}
                    >
                      <Image
                        source={require('@/assets/images/icon-play-circle.png')}
                        style={{ width: 28, height: 25 }}
                      />
                    </View>
                    <Text className="text-xs text-[#9B9B9B]">发送直播</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </>
  )
}
