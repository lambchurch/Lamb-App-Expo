import { FlashList } from '@shopify/flash-list'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useState, useRef, useMemo, useCallback } from 'react'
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

import MessageBubble from '@/components/chat/MessageBubble'
import Icons from '@/components/common/Icons'
import { emojis } from '@/components/emojis'
import { useUserInfo } from '@/hooks'
import { useAppSelector, useAppDispatch } from '@/hooks/useRedux'
import useWebSocket from '@/hooks/useWebSocket'
import { useGetMessagesQuery } from '@/services/message.service'
import { getChatKey, addMessage } from '@/store/slices/messages.slice'
import { WSMessage, SendMessagePayload } from '@/types/message'
import { screenOptionsHasTitleBack } from '@/utils'

// 模块级常量，避免 selector 每次返回新的空数组引用导致不必要的重渲染
const EMPTY_MESSAGES: WSMessage[] = []

export default function ChatScreen() {
  const { id, displayName: friendName, avatar: friendAvatar } = useLocalSearchParams()
  const friendId = Number(id)
  const dispatch = useAppDispatch()
  const { userInfo } = useUserInfo()
  const currentUserId: number = userInfo?.userId ?? 0
  const currentUserAvatar: string = userInfo?.avatar ?? ''
  const currentUserName: string = userInfo?.displayName ?? userInfo?.username ?? ''
  const chatKey = useMemo(
    () => getChatKey('member', friendId, currentUserId),
    [friendId, currentUserId]
  )
  // console.log("userInfo",userInfo)
  // WS 连接
  const { isConnected, sendMessage } = useWebSocket()

  // 历史消息
  // const { data: historyData, isLoading: historyLoading } = useGetMessagesQuery({
  //   destinationId: friendId,
  //   dtype: 'member',
  //   page: 1,
  //   size: 50,
  // })

  // 从 Redux store 获取实时消息
  const storeMessages = useAppSelector((state: any) => {
    const allKeys = Object.keys(state.messages?.conversations ?? {})
    __DEV__ &&
      console.log(
        '[selector] chatKey:',
        chatKey,
        '| allKeys:',
        allKeys,
        '| currentUserId:',
        currentUserId
      )
    return state.messages?.conversations?.[chatKey] ?? EMPTY_MESSAGES
  })

  __DEV__ &&
    console.log('[render] storeMessages length:', storeMessages.length, 'chatKey:', chatKey)

  // 合并历史消息和实时消息（通过 id 去重）
  const messages: WSMessage[] = useMemo(() => {
    // const historyMsgs: WSMessage[] = historyData?.data?.list || historyData?.data || []
    const merged = new Map<string, WSMessage>()
    // historyMsgs.forEach(m => merged.set(m.id, m))
    storeMessages.forEach(m => merged.set(m.id, m))
    return Array.from(merged.values()).sort((a, b) => a.createdAt - b.createdAt)
  }, [storeMessages])

  __DEV__ && console.log('[render] messages length:', messages.length)

  const [inputText, setInputText] = useState('')
  const [showKeyboard, setShowKeyboard] = useState(true)
  const [showEmojiPanel, setShowEmojiPanel] = useState(false)
  const [showMorePanel, setShowMorePanel] = useState(false)
  const [isManuallyDismissKeyboard, setIsManuallyDismissKeyboard] = useState(false)
  const flashListRef = useRef<FlashList<any>>(null)
  const historyLoading = false

  // 好友信息（从好友详情页路由参数传入）
  const friendInfo = useMemo(
    () => ({
      id: id as string,
      displayName: (friendName as string) || '好友',
      avatar: (friendAvatar as string) || '',
    }),
    [id, friendName, friendAvatar]
  )
  const handleSendMessage = useCallback(() => {
    if (!inputText.trim()) {
      Alert.alert('提示', '请输入消息内容')
      return
    }

    if (!isConnected) {
      Alert.alert('提示', '网络连接断开，请稍后重试')
      return
    }

    const payload: SendMessagePayload = {
      destination: friendId,
      source: currentUserId,
      dtype: 'member',
      ctype: 'text',
      text: { content: inputText.trim() },
    }

    // 乐观更新：发送后立即写入 Redux，服务端回传时 addMessage 内部会通过 id 去重
    const optimisticMessage: WSMessage = {
      id: `local_${Date.now()}`,
      createdAt: Date.now(),
      source: currentUserId,
      destination: friendId,
      dtype: 'member',
      ctype: 'text',
      text: { content: inputText.trim() },
    }
    dispatch(addMessage(optimisticMessage))

    sendMessage(payload)
    setInputText('')

    setTimeout(() => {
      flashListRef.current?.scrollToEnd({ animated: true })
    }, 100)
  }, [inputText, isConnected, friendId, currentUserId, dispatch, sendMessage])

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
            extraData={messages.length}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <MessageBubble
                message={item}
                currentUserId={currentUserId}
                currentUserAvatar={currentUserAvatar}
                friendAvatar={friendInfo.avatar}
                allMessages={messages}
              />
            )}
            estimatedItemSize={80}
            contentContainerStyle={{
              paddingTop: 10,
              paddingBottom: 10,
            }}
            onContentSizeChange={() => {
              flashListRef.current?.scrollToEnd({ animated: false })
            }}
            ListEmptyComponent={
              historyLoading ? (
                <View className="items-center py-10">
                  <Text className="text-gray-400">加载中...</Text>
                </View>
              ) : (
                <View className="items-center py-10">
                  <Text className="text-gray-400">暂无消息记录</Text>
                </View>
              )
            }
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
