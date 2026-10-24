import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useState, useRef, useMemo, useCallback, useEffect } from 'react'
import {
  TouchableOpacity,
  Pressable,
  View,
  Text,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Keyboard,
} from 'react-native'
import { v4 as uuidv4 } from 'uuid'

import MessageBubble from '@/components/chat/MessageBubble'
import Icons from '@/components/common/Icons'
import { emojis } from '@/components/emojis'
import { useBindActiveChat, useUserInfo } from '@/hooks'
import { useAppSelector, useAppDispatch } from '@/hooks/useRedux'
import useWebSocket from '@/hooks/useWebSocket'
import { useGetGroupDetailQuery } from '@/services'
import {
  getChatKey,
  addMessage,
  updateMessage,
  loadOlderMessages,
} from '@/store/slices/messages.slice'
import { WSMessage, SendMessagePayload, encodeMediaExtra } from '@/types/message'
import { screenOptionsHasTitleBack, plainHeaderItems } from '@/utils'
import { chatCameraPickerOptions, chatLibraryPickerOptions } from '@/utils/chatMediaPicker'
import { prepareChatMedia, yieldToUI } from '@/utils/compressChatMedia'

import 'react-native-get-random-values'
import * as DocumentPicker from 'expo-document-picker'

import {
  resolvePickedFileName,
  uploadFileWithProgress,
  useCreateShareFileMutation,
  useGetSharedFileMutation,
} from '@/services/file.service'

// 模块级常量，避免 selector 每次返回新的空数组引用导致不必要的重渲染
const EMPTY_MESSAGES: WSMessage[] = []

export default function GroupChatScreen() {
  const router = useRouter()
  const { id, name: groupName, avatar: groupAvatar } = useLocalSearchParams()
  const groupId = Number(id)
  const dispatch = useAppDispatch()
  const { userInfo } = useUserInfo()
  const currentUserId: number = userInfo?.userId ?? 0
  const currentUserAvatar: string = userInfo?.avatar ?? ''
  const currentUserName: string = userInfo?.displayName ?? userInfo?.username ?? ''
  const chatKey = useMemo(() => getChatKey('group', groupId), [groupId])
  const { isConnected, sendMessage } = useWebSocket()

  // 历史消息
  // const { data: historyData, isLoading: historyLoading } = useGetMessagesQuery({
  //   destinationId: groupId,
  //   dtype: 'group',
  //   page: 1,
  //   size: 50,
  // })

  // 从 Redux store 获取实时消息
  const storeMessages = useAppSelector((state: any) => {
    return state.messages?.conversations?.[chatKey] ?? EMPTY_MESSAGES
  })
  // 合并历史消息和实时消息（通过 id 去重）
  const messages: WSMessage[] = useMemo(() => {
    // const historyMsgs: WSMessage[] = historyData?.data?.list || historyData?.data || []
    const merged = new Map<string, WSMessage>()
    // historyMsgs.forEach(m => merged.set(m.id, m))
    storeMessages.forEach((m: WSMessage) => merged.set(m.id as string, m))
    return Array.from(merged.values()).sort((a, b) => a.createdAt - b.createdAt)
  }, [storeMessages])

  const [inputText, setInputText] = useState('')
  const [showKeyboard, setShowKeyboard] = useState(true)
  const [showEmojiPanel, setShowEmojiPanel] = useState(false)
  const [showMorePanel, setShowMorePanel] = useState(false)
  const [isManuallyDismissKeyboard, setIsManuallyDismissKeyboard] = useState(false)
  const flashListRef = useRef<FlashList<any>>(null)
  const historyLoading = false
  const [createShareFile] = useCreateShareFileMutation()
  const [getSharedFile] = useGetSharedFileMutation()
  const token = useAppSelector((state: any) => state.user.token)

  const groupInfo = useMemo(
    () => ({
      id: id as string,
      name: (Array.isArray(groupName) ? groupName[0] : groupName) || '群聊',
      avatar: (Array.isArray(groupAvatar) ? groupAvatar[0] : groupAvatar) || '',
    }),
    [id, groupName, groupAvatar]
  )

  useBindActiveChat({
    ready: groupId > 0,
    chatKey,
    dtype: 'group',
    peerId: groupId,
    name: groupInfo.name,
    avatar: groupInfo.avatar,
  })

  const lastMessageId = messages[messages.length - 1]?.id
  const lastMessageIdRef = useRef<string | undefined>(undefined)
  const hasMoreRef = useRef(true)
  const loadingMoreRef = useRef(false)
  const didInitialScrollRef = useRef(false)

  useEffect(() => {
    hasMoreRef.current = true
    didInitialScrollRef.current = false
    lastMessageIdRef.current = undefined
  }, [chatKey])

  useEffect(() => {
    if (!lastMessageId) return
    if (!didInitialScrollRef.current) {
      flashListRef.current?.scrollToEnd({ animated: false })
      didInitialScrollRef.current = true
      lastMessageIdRef.current = lastMessageId
      return
    }
    if (lastMessageIdRef.current !== lastMessageId) {
      lastMessageIdRef.current = lastMessageId
      flashListRef.current?.scrollToEnd({ animated: true })
    }
  }, [lastMessageId])

  const handleLoadOlder = useCallback(async () => {
    if (!chatKey || !messages.length || loadingMoreRef.current || !hasMoreRef.current) return
    loadingMoreRef.current = true
    try {
      const result = (await dispatch(
        loadOlderMessages({ chatKey, before: messages[0].createdAt })
      ).unwrap()) as { messages: WSMessage[] }
      if (!result.messages.length || result.messages.length < 50) {
        hasMoreRef.current = false
      }
    } finally {
      loadingMoreRef.current = false
    }
  }, [chatKey, messages, dispatch])

  const { data: groupDetail } = useGetGroupDetailQuery({ groupId }, { skip: !groupId })
  const { memberNameMap, memberAvatarMap } = useMemo(() => {
    const names = new Map<string, string>()
    const avatars = new Map<string, string>()
    const data = groupDetail?.data || {}
    const lists = [...(data.participants || []), ...(data.managers || [])]
    lists.forEach((item: any) => {
      const user = item?.contactee || item?.user || item
      const memberId = user?.id ?? item?.id
      if (!memberId) return
      const name = user?.displayName || user?.nickname || item?.displayName || item?.nickname
      const avatar = user?.avatar || item?.avatar || ''
      if (name) names.set(String(memberId), name)
      if (avatar) avatars.set(String(memberId), avatar)
    })
    return { memberNameMap: names, memberAvatarMap: avatars }
  }, [groupDetail])

  const sendPickedMedia = useCallback(
    async (assets: ImagePicker.ImagePickerAsset[]) => {
      if (!assets?.length) return

      if (!isConnected) {
        Alert.alert('提示', '网络连接断开，请稍后重试')
        return
      }

      const pending = assets.map(asset => {
        const { uri, mimeType, fileName } = asset
        const messageType: 'image' | 'video' =
          mimeType?.startsWith('video/') || asset.type === 'video' ? 'video' : 'image'
        const ext = messageType === 'video' ? 'mp4' : 'jpg'
        const name = fileName || `${messageType}_${Date.now()}.${ext}`
        const mediaType = name.split('.').pop()
        const id = uuidv4()
        const extra =
          messageType === 'image' ? encodeMediaExtra(asset.width, asset.height) : undefined
        const placeholder: WSMessage = {
          id,
          createdAt: Math.floor(Date.now() / 1000),
          destination: groupId,
          source: currentUserId,
          dtype: 'group',
          ctype: 'media',
          media: {
            thumbnail: uri,
            hd: uri,
            original: uri,
            type: messageType,
            mediaType,
          },
          extra,
          uploadStatus: 'uploading',
          uploadProgress: 0,
        }
        dispatch(addMessage(placeholder))
        return { id, asset, uri, mimeType, name, messageType, mediaType }
      })

      flashListRef.current?.scrollToEnd({ animated: true })
      await yieldToUI()

      for (const item of pending) {
        const patchBase = {
          id: item.id,
          dtype: 'group' as const,
          destination: groupId,
          source: currentUserId,
        }
        let lastProgress = -1
        try {
          const prepared = await prepareChatMedia(item.asset)
          const uploadUri = prepared.uri
          const uploadName = prepared.name
          const uploadMime = prepared.mimeType
          const preparedMediaType = uploadName.split('.').pop() || item.mediaType
          const extra =
            item.messageType === 'image'
              ? encodeMediaExtra(prepared.width, prepared.height)
              : undefined

          dispatch(
            updateMessage({
              ...patchBase,
              patch: {
                extra,
                media: {
                  thumbnail: uploadUri,
                  hd: uploadUri,
                  original: uploadUri,
                  type: item.messageType,
                  mediaType: preparedMediaType,
                },
              },
            })
          )

          const uploadResult = await uploadFileWithProgress({
            file: { uri: uploadUri, name: uploadName, type: uploadMime } as any,
            token,
            onProgress: (progress: number) => {
              const rounded = Math.round(progress / 5) * 5
              if (rounded === lastProgress) return
              lastProgress = rounded
              dispatch(updateMessage({ ...patchBase, patch: { uploadProgress: rounded } }))
            },
          })

          dispatch(updateMessage({ ...patchBase, patch: { uploadProgress: 92 } }))

          const shareResult = await createShareFile({
            body: {
              fileId: uploadResult.data.fileId,
              groupId,
            },
          }).unwrap()

          const fileDataResult = await getSharedFile({
            sharedId: shareResult.data.sharedId,
          })

          const fileUrl: string = fileDataResult.data.data.url
          const mediaType = fileDataResult.data.data.name?.split('.').pop() || preparedMediaType
          const thumbnail = fileUrl

          dispatch(
            updateMessage({
              ...patchBase,
              patch: {
                uploadStatus: 'done',
                uploadProgress: 100,
                extra,
                media: {
                  thumbnail,
                  hd: fileUrl,
                  original: fileUrl,
                  type: item.messageType,
                  mediaType,
                },
              },
            })
          )

          sendMessage({
            id: item.id,
            destination: groupId,
            source: currentUserId,
            dtype: 'group',
            ctype: 'media',
            extra,
            media: {
              thumbnail,
              hd: fileUrl,
              original: fileUrl,
              type: item.messageType,
              mediaType,
            },
          })
        } catch (err) {
          __DEV__ && console.warn('[upload] 单文件上传异常:', err)
          dispatch(updateMessage({ ...patchBase, patch: { uploadStatus: 'failed' } }))
        }
      }
    },
    [
      isConnected,
      groupId,
      currentUserId,
      token,
      dispatch,
      sendMessage,
      createShareFile,
      getSharedFile,
    ]
  )

  /**
   * 选择并上传多个图片/视频
   * 流程：多选 → 逐个调 uploadFile → 成功后发送 media 消息（乐观更新）
   */
  const handleImagesAndVideos = useCallback(async () => {
    const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!granted) {
      Alert.alert('提示', '需要相册权限才能选择图片或视频')
      return
    }

    const result = await ImagePicker.launchImageLibraryAsync(chatLibraryPickerOptions)

    if (result.canceled || !result.assets?.length) return
    await sendPickedMedia(result.assets)
  }, [sendPickedMedia])

  const handleCamera = useCallback(async () => {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync()
    if (!granted) {
      Alert.alert('提示', '需要相机权限才能拍照或录像')
      return
    }

    const result = await ImagePicker.launchCameraAsync(chatCameraPickerOptions)

    if (result.canceled || !result.assets?.length) return
    await sendPickedMedia(result.assets)
  }, [sendPickedMedia])

  /**
   * 选择并发送文件
   * 流程：系统文件选择 → 乐观插入 → uploadFile → share → 发送 ctype:file
   */
  const handleFiles = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      multiple: true,
      copyToCacheDirectory: true,
    })
    if (result.canceled || !result.assets?.length) return

    if (!isConnected) {
      Alert.alert('提示', '网络连接断开，请稍后重试')
      return
    }

    const pending = result.assets.map(asset => {
      const name = resolvePickedFileName(asset)
      const size = asset.size ?? 0
      const id = uuidv4()
      const placeholder: WSMessage = {
        id,
        createdAt: Math.floor(Date.now() / 1000),
        destination: groupId,
        source: currentUserId,
        dtype: 'group',
        ctype: 'file',
        file: {
          hash: '',
          name,
          size,
          url: asset.uri,
        },
        uploadStatus: 'uploading',
        uploadProgress: 0,
      }
      dispatch(addMessage(placeholder))
      return {
        id,
        uri: asset.uri,
        mimeType: asset.mimeType || 'application/octet-stream',
        name,
        size,
      }
    })

    setTimeout(() => {
      flashListRef.current?.scrollToEnd({ animated: true })
    }, 80)

    for (const item of pending) {
      const patchBase = {
        id: item.id,
        dtype: 'group' as const,
        destination: groupId,
        source: currentUserId,
      }
      let lastProgress = -1
      try {
        const uploadResult = await uploadFileWithProgress({
          file: { uri: item.uri, name: item.name, type: item.mimeType } as any,
          token,
          onProgress: (progress: number) => {
            const rounded = Math.round(progress / 5) * 5
            if (rounded === lastProgress) return
            lastProgress = rounded
            dispatch(updateMessage({ ...patchBase, patch: { uploadProgress: rounded } }))
          },
        })
        dispatch(updateMessage({ ...patchBase, patch: { uploadProgress: 92 } }))

        const shareResult = await createShareFile({
          body: {
            fileId: uploadResult.data.fileId,
            groupId,
          },
        }).unwrap()

        const fileDataResult = await getSharedFile({
          sharedId: shareResult.data.sharedId,
        })
        const fileData = fileDataResult.data.data
        const fileId = uploadResult.data.fileId
        const fileUrl: string = fileData.url
        const fileName: string = item.name || fileData.name
        const fileSize: number = item.size || fileData.size || 0

        const filePayload = {
          hash: String(fileId),
          name: fileName,
          size: fileSize,
          url: fileUrl,
          fileId,
        }

        dispatch(
          updateMessage({
            ...patchBase,
            patch: {
              uploadStatus: 'done',
              uploadProgress: 100,
              file: filePayload,
            },
          })
        )

        sendMessage({
          id: item.id,
          destination: groupId,
          source: currentUserId,
          dtype: 'group',
          ctype: 'file',
          file: filePayload,
        })
      } catch (err) {
        __DEV__ && console.warn('[upload] 文件上传异常:', err)
        dispatch(updateMessage({ ...patchBase, patch: { uploadStatus: 'failed' } }))
      }
    }
  }, [
    isConnected,
    groupId,
    currentUserId,
    token,
    dispatch,
    sendMessage,
    createShareFile,
    getSharedFile,
  ])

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
      destination: groupId,
      source: currentUserId,
      dtype: 'group',
      ctype: 'text',
      text: { content: inputText.trim() },
      id: uuidv4(),
    }
    // console.log('payload222', payload)
    // 乐观更新：发送后立即写入 Redux，服务端回传时 addMessage 内部会通过 id 去重
    const optimisticMessage: WSMessage = {
      createdAt: Math.floor(Date.now() / 1000), // 秒级时间戳，与服务端保持一致
      ...payload,
    }
    dispatch(addMessage(optimisticMessage))

    sendMessage(payload)
    setInputText('')

    setTimeout(() => {
      flashListRef.current?.scrollToEnd({ animated: true })
    }, 100)
  }, [inputText, isConnected, groupId, currentUserId, dispatch, sendMessage])

  const toggleVoiceInput = () => {
    setShowKeyboard(!showKeyboard)
    setShowEmojiPanel(false)
    setShowMorePanel(false)
  }
  // useEffect(() => {
  //   dispatch(clearAllMessages())  // 清除后删掉这行
  // }, [])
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
    switch (action) {
      case 'album':
        // Alert.alert('相册', '打开相册功能')
        handleImagesAndVideos()
        break
      case 'camera':
        handleCamera()
        break
      case 'file':
        handleFiles()
        break
      case 'voiceCall':
        Alert.alert('语音通话', '发起语音通话')
        break
      case 'live':
        Alert.alert('直播', '发送直播')
        break
    }
  }

  const moreButton = (
    <Pressable
      className="mr-4"
      onPress={() => {
        router.push({
          pathname: `/groupDetail/${groupId}`,
          params: {
            displayName: groupInfo.name,
            avatar: groupInfo.avatar,
          },
        })
      }}
      hitSlop={12}
    >
      <Icons.Ionicons name="ellipsis-horizontal" size={24} color="#000" />
    </Pressable>
  )

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: groupInfo.name,
          headerRight: () => moreButton,
          unstable_headerRightItems: () => plainHeaderItems(moreButton),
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
            extraData={`${messages.map(m => `${m.id}:${m.uploadStatus ?? ''}:${m.uploadProgress ?? ''}:${m.extra ?? ''}`).join('|')}|${memberNameMap.size}|${memberAvatarMap.size}`}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <MessageBubble
                message={item}
                currentUserId={currentUserId}
                currentUserAvatar={currentUserAvatar}
                senderAvatar={memberAvatarMap.get(String(item.source)) || ''}
                allMessages={messages}
                senderName={memberNameMap.get(String(item.source)) || '群成员'}
              />
            )}
            estimatedItemSize={80}
            contentContainerStyle={{
              paddingTop: 10,
              paddingBottom: 10,
            }}
            onStartReached={handleLoadOlder}
            onStartReachedThreshold={0.1}
            onContentSizeChange={() => {
              if (!didInitialScrollRef.current && messages.length) {
                flashListRef.current?.scrollToEnd({ animated: false })
              }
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
                  placeholderTextColor="#9CA3AF"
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
