import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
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
import Toast from 'react-native-toast-message'
import { v4 as uuidv4 } from 'uuid'

import ChatComposer from '@/components/chat/ChatComposer'
import { MessageActionMenuProvider } from '@/components/chat/MessageActionMenu'
import MessageBubble from '@/components/chat/MessageBubble'
import QuoteDraftBar from '@/components/chat/QuoteDraftBar'
import { type VoiceSendPayload } from '@/components/chat/VoiceRecordOverlay'
import Icons from '@/components/common/Icons'
import { emojis } from '@/components/emojis'
import { useBindActiveChat, useChatDraft, useKeyboardHeight, useUserInfo } from '@/hooks'
import { useAppSelector, useAppDispatch } from '@/hooks/useRedux'
import useWebSocket from '@/hooks/useWebSocket'
import { useGetFriendsListQuery, useGetGroupDetailQuery } from '@/services'
import {
  getChatKey,
  addMessage,
  updateMessage,
  loadMessagesAround,
  loadOlderMessages,
} from '@/store/slices/messages.slice'
import { WSMessage, SendMessagePayload, encodeMediaExtra, encodeVideoExtra } from '@/types/message'
import { screenOptionsHasTitleBack, plainHeaderItems } from '@/utils'
import { chatCameraPickerOptions, chatLibraryPickerOptions } from '@/utils/chatMediaPicker'
import { toPickedImage } from '@/utils/clipboardImage'
import { prepareChatMedia, yieldToUI } from '@/utils/compressChatMedia'
import { friendParty } from '@/utils/friendParty'
import { documentToMediaAsset, mediaKindFromFileName } from '@/utils/mediaFileKind'
import { buildOutgoingText } from '@/utils/outgoingText'
import { createVideoThumbnail, uploadVideoCover } from '@/utils/videoThumbnail'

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
  const { id, name: groupName, avatar: groupAvatar, focusId, focusAt } = useLocalSearchParams()
  const focusMessageId = String(Array.isArray(focusId) ? focusId[0] : focusId || '')
  const focusCreatedAt = Number(Array.isArray(focusAt) ? focusAt[0] : focusAt)
  const groupId = Number(id)
  const dispatch = useAppDispatch()
  const { userInfo } = useUserInfo()
  const currentUserId: number = userInfo?.userId ?? 0
  const currentUserAvatar: string = userInfo?.avatar ?? ''
  const chatKey = useMemo(() => getChatKey('group', groupId), [groupId])
  const { isConnected, sendMessage } = useWebSocket()

  // 从 Redux store 获取实时消息
  const storeMessages = useAppSelector((state: any) => {
    return state.messages?.conversations?.[chatKey] ?? EMPTY_MESSAGES
  })
  const lastTextSignature = useAppSelector(
    (state: any) => state.messages?.lastTextSignatures?.[chatKey]?.signature || ''
  )
  // 合并历史消息和实时消息（通过 id 去重）
  const messages: WSMessage[] = useMemo(() => {
    // const historyMsgs: WSMessage[] = historyData?.data?.list || historyData?.data || []
    const merged = new Map<string, WSMessage>()
    // historyMsgs.forEach(m => merged.set(m.id, m))
    storeMessages.forEach((m: WSMessage) => merged.set(m.id as string, m))
    return Array.from(merged.values()).sort((a, b) => a.createdAt - b.createdAt)
  }, [storeMessages])

  const [inputText, setInputText] = useState('')
  const { height: keyboardHeight, shown: keyboardShown, panelHeight } = useKeyboardHeight()
  const [showKeyboard, setShowKeyboard] = useState(true)
  const [showEmojiPanel, setShowEmojiPanel] = useState(false)
  const [showMorePanel, setShowMorePanel] = useState(false)
  const accessoryOpen = showEmojiPanel || showMorePanel
  const [isManuallyDismissKeyboard, setIsManuallyDismissKeyboard] = useState(false)
  const [quotedMessage, setQuotedMessage] = useState<WSMessage | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [textSelecting, setTextSelecting] = useState(false)
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flashListRef = useRef<FlashList<any>>(null)
  const inputRef = useRef<TextInput>(null)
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

  const { clearDraft } = useChatDraft({
    chatKey,
    dtype: 'group',
    peerId: groupId,
    name: groupInfo.name,
    avatar: groupInfo.avatar,
    inputText,
    setInputText,
  })

  const lastMessageId = messages[messages.length - 1]?.id
  const lastMessageIdRef = useRef<string | undefined>(undefined)
  const hasMoreRef = useRef(true)
  const loadingMoreRef = useRef(false)
  const didInitialScrollRef = useRef(false)
  const stickToBottomRef = useRef(true)
  const pinKeyboardRef = useRef(false)
  const userDraggedRef = useRef(false)
  const offsetRef = useRef(0)
  const blockHistoryRef = useRef(false)
  const pendingFocusId = useRef('')
  const consumedFocusId = useRef('')
  const skipBottomScroll = useRef(false)
  if (focusMessageId && consumedFocusId.current !== focusMessageId) {
    pendingFocusId.current = focusMessageId
  }

  const scrollListToBottom = useCallback((animated = true) => {
    const frame = requestAnimationFrame(() => {
      flashListRef.current?.scrollToEnd({ animated })
    })
    const timer = setTimeout(() => {
      flashListRef.current?.scrollToEnd({ animated })
    }, 80)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    hasMoreRef.current = true
    didInitialScrollRef.current = false
    lastMessageIdRef.current = undefined
    stickToBottomRef.current = true
    pinKeyboardRef.current = false
    userDraggedRef.current = false
  }, [chatKey])

  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = []
    const clearTimers = () => {
      timers.forEach(clearTimeout)
      timers = []
    }
    const scroll = () => {
      if (blockHistoryRef.current || skipBottomScroll.current) return
      if (!stickToBottomRef.current && !pinKeyboardRef.current) return
      stickToBottomRef.current = true
      flashListRef.current?.scrollToEnd({ animated: false })
    }
    const arm = () => {
      if (blockHistoryRef.current || skipBottomScroll.current) return
      if (!stickToBottomRef.current && !pinKeyboardRef.current) return
      pinKeyboardRef.current = true
      clearTimers()
      scroll()
      timers = [48, 160, 320].map(ms => setTimeout(scroll, ms))
      timers.push(
        setTimeout(() => {
          pinKeyboardRef.current = false
        }, 360)
      )
    }
    const disarm = () => {
      pinKeyboardRef.current = false
      clearTimers()
    }
    const subs = [
      Keyboard.addListener('keyboardWillShow', arm),
      Keyboard.addListener('keyboardDidShow', arm),
      Keyboard.addListener('keyboardWillHide', disarm),
      Keyboard.addListener('keyboardDidHide', disarm),
    ]
    return () => {
      subs.forEach(sub => sub.remove())
      disarm()
    }
  }, [])

  useEffect(() => {
    if (!focusMessageId || !chatKey || !Number.isFinite(focusCreatedAt)) return
    if (consumedFocusId.current === focusMessageId) return
    dispatch(loadMessagesAround({ chatKey, createdAt: focusCreatedAt }))
  }, [chatKey, dispatch, focusCreatedAt, focusMessageId])

  useEffect(() => {
    const targetId = pendingFocusId.current
    if (!targetId) return
    const index = messages.findIndex(message => String(message.id) === targetId)
    if (index < 0) return
    pendingFocusId.current = ''
    consumedFocusId.current = targetId
    skipBottomScroll.current = true
    const frame = requestAnimationFrame(() => {
      flashListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.4 })
      setHighlightId(targetId)
      if (highlightTimer.current) clearTimeout(highlightTimer.current)
      highlightTimer.current = setTimeout(() => setHighlightId(null), 1600)
    })
    router.setParams({ focusId: '', focusAt: '' })
    return () => cancelAnimationFrame(frame)
  }, [messages, router])

  useEffect(() => {
    if (pendingFocusId.current || focusMessageId || skipBottomScroll.current) return
    if (!lastMessageId) return
    if (!didInitialScrollRef.current) {
      flashListRef.current?.scrollToEnd({ animated: false })
      didInitialScrollRef.current = true
      lastMessageIdRef.current = lastMessageId
      return
    }
    if (lastMessageIdRef.current !== lastMessageId) {
      lastMessageIdRef.current = lastMessageId
      if (stickToBottomRef.current && !blockHistoryRef.current) {
        flashListRef.current?.scrollToEnd({ animated: true })
      }
    }
  }, [focusMessageId, lastMessageId])

  useEffect(() => {
    if (pendingFocusId.current || focusMessageId || skipBottomScroll.current) return
    if (!messages.length || userDraggedRef.current || blockHistoryRef.current) return
    if (!stickToBottomRef.current) return
    flashListRef.current?.scrollToEnd({ animated: false })
  }, [focusMessageId, messages.length])

  const holdScrollPosition = useCallback(() => {
    blockHistoryRef.current = true
    const offset = offsetRef.current
    const frame = requestAnimationFrame(() => {
      flashListRef.current?.scrollToOffset({ offset, animated: false })
    })
    const timer = setTimeout(() => {
      flashListRef.current?.scrollToOffset({ offset, animated: false })
    }, 120)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      blockHistoryRef.current = false
      if (pendingFocusId.current || focusMessageId || skipBottomScroll.current) {
        if (skipBottomScroll.current && !focusMessageId && !pendingFocusId.current) {
          skipBottomScroll.current = false
        }
      }
      return () => {
        blockHistoryRef.current = true
      }
    }, [focusMessageId])
  )

  const handleQuote = useCallback((message: WSMessage) => {
    setQuotedMessage(message)
    setShowKeyboard(true)
    setShowEmojiPanel(false)
    setShowMorePanel(false)
    setTimeout(() => inputRef.current?.focus(), 80)
  }, [])

  const handleLocateQuote = useCallback(
    (quoteId: string) => {
      const index = messages.findIndex(m => String(m.id) === String(quoteId))
      if (index < 0) {
        Toast.show({ type: 'error', text2: '找不到原文' })
        return
      }
      flashListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.35 })
      setHighlightId(String(quoteId))
      if (highlightTimer.current) clearTimeout(highlightTimer.current)
      highlightTimer.current = setTimeout(() => setHighlightId(null), 1600)
    },
    [messages]
  )

  const handleLoadOlder = useCallback(async () => {
    if (!chatKey || !messages.length || loadingMoreRef.current || !hasMoreRef.current) return
    loadingMoreRef.current = true
    try {
      await dispatch(loadOlderMessages({ chatKey, before: messages[0].createdAt })).unwrap()
      hasMoreRef.current = false
    } finally {
      loadingMoreRef.current = false
    }
  }, [chatKey, messages, dispatch])

  const { data: groupDetail, refetch: refetchGroupDetail } = useGetGroupDetailQuery(
    { groupId },
    { skip: !groupId, refetchOnMountOrArgChange: true, refetchOnFocus: true }
  )
  const { data: friendsData } = useGetFriendsListQuery(undefined, { skip: !groupId })
  const { memberNameMap, memberAvatarMap } = useMemo(() => {
    const names = new Map<string, string>()
    const avatars = new Map<string, string>()
    const put = (memberId: unknown, name?: string, avatar?: string) => {
      if (memberId == null || memberId === '') return
      const key = String(memberId)
      if (name && !names.has(key)) names.set(key, name)
      if (avatar && !avatars.has(key)) avatars.set(key, avatar)
    }
    const data = groupDetail?.data || {}
    const lists = [...(data.participants || []), ...(data.managers || [])]
    lists.forEach((item: any) => {
      const user = item?.contactee || item?.user || item
      put(
        user?.id ?? item?.id,
        user?.displayName || user?.nickname || item?.displayName || item?.nickname,
        user?.avatar || item?.avatar || ''
      )
    })
    const friends = Array.isArray(friendsData?.data) ? friendsData.data : []
    friends.forEach((item: any) => {
      const user = friendParty(item, currentUserId)
      put(user?.id ?? user?.userId, user?.displayName || user?.nickname, user?.avatar)
    })
    return { memberNameMap: names, memberAvatarMap: avatars }
  }, [groupDetail, friendsData, currentUserId])

  const memberRefreshAtRef = useRef(0)
  useEffect(() => {
    const latest = messages[messages.length - 1]
    if (!groupId || !latest) return
    const senderId = String(latest.source)
    if (!senderId || senderId === String(currentUserId) || memberNameMap.has(senderId)) return
    const now = Date.now()
    if (now - memberRefreshAtRef.current < 2000) return
    memberRefreshAtRef.current = now
    refetchGroupDetail()
  }, [messages, memberNameMap, groupId, currentUserId, refetchGroupDetail])

  const sendPickedMedia = useCallback(
    async (assets: ImagePicker.ImagePickerAsset[]) => {
      if (!assets?.length) return

      if (!isConnected) {
        Alert.alert('提示', '网络连接断开，请稍后重试')
        return
      }

      const quoteId = quotedMessage?.id
      if (quoteId) setQuotedMessage(null)

      const pending = assets.map((asset, index) => {
        const { uri, mimeType, fileName } = asset
        const messageType: 'image' | 'video' =
          mimeType?.startsWith('video/') || asset.type === 'video' ? 'video' : 'image'
        const ext = messageType === 'video' ? 'mp4' : 'jpg'
        const name = fileName || `${messageType}_${Date.now()}.${ext}`
        const mediaType = name.split('.').pop()
        const id = uuidv4()
        const extra =
          messageType === 'image' ? encodeMediaExtra(asset.width, asset.height) : undefined
        const itemQuoteId = index === 0 ? quoteId : undefined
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
          ...(itemQuoteId ? { quoteId: itemQuoteId } : {}),
        }
        dispatch(addMessage(placeholder))
        return { id, asset, uri, mimeType, name, messageType, mediaType, quoteId: itemQuoteId }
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
          const [prepared, cover] = await Promise.all([
            prepareChatMedia(item.asset),
            item.messageType === 'video' ? createVideoThumbnail(item.uri) : Promise.resolve(null),
          ])
          const uploadUri = prepared.uri
          const uploadName = prepared.name
          const uploadMime = prepared.mimeType
          const preparedMediaType = uploadName.split('.').pop() || item.mediaType
          const coverSize = {
            width: cover?.width || prepared.width,
            height: cover?.height || prepared.height,
          }
          const localExtra =
            item.messageType === 'image'
              ? encodeMediaExtra(prepared.width, prepared.height)
              : encodeVideoExtra(coverSize.width, coverSize.height, cover?.uri)

          dispatch(
            updateMessage({
              ...patchBase,
              patch: {
                extra: localExtra,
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

          const coverUpload =
            item.messageType === 'video' && cover
              ? uploadVideoCover(cover, {
                  token,
                  createShareFile,
                  getSharedFile,
                  shareBody: fileId => ({ fileId, groupId }),
                })
              : Promise.resolve(undefined)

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
          const coverUrl = await coverUpload
          const extra =
            item.messageType === 'image'
              ? encodeMediaExtra(prepared.width, prepared.height)
              : encodeVideoExtra(coverSize.width, coverSize.height, coverUrl)
          const shownExtra =
            item.messageType === 'video'
              ? encodeVideoExtra(coverSize.width, coverSize.height, coverUrl || cover?.uri)
              : extra

          dispatch(
            updateMessage({
              ...patchBase,
              patch: {
                uploadStatus: 'done',
                uploadProgress: 100,
                extra: shownExtra,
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
            ...(item.quoteId ? { quoteId: item.quoteId } : {}),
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
      quotedMessage,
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
   * 选择并发送文件。
   * 图片、视频后缀走已有的媒体消息；其余仍是文件消息。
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

    const quoteId = quotedMessage?.id
    const mediaAssets: ImagePicker.ImagePickerAsset[] = []
    const fileAssets: DocumentPicker.DocumentPickerAsset[] = []
    result.assets.forEach(asset => {
      const name = resolvePickedFileName(asset)
      const kind = mediaKindFromFileName(name)
      if (!kind) {
        fileAssets.push(asset)
        return
      }
      mediaAssets.push(
        documentToMediaAsset({
          uri: asset.uri,
          name,
          mimeType: asset.mimeType,
          size: asset.size,
          kind,
        })
      )
    })

    if (mediaAssets.length) {
      await sendPickedMedia(mediaAssets)
    } else if (quoteId) {
      setQuotedMessage(null)
    }

    if (!fileAssets.length) return

    const pending = fileAssets.map((asset, index) => {
      const name = resolvePickedFileName(asset)
      const size = asset.size ?? 0
      const id = uuidv4()
      const itemQuoteId = mediaAssets.length === 0 && index === 0 ? quoteId : undefined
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
        ...(itemQuoteId ? { quoteId: itemQuoteId } : {}),
      }
      dispatch(addMessage(placeholder))
      return {
        id,
        uri: asset.uri,
        mimeType: asset.mimeType || 'application/octet-stream',
        name,
        size,
        quoteId: itemQuoteId,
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
          ...(item.quoteId ? { quoteId: item.quoteId } : {}),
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
    quotedMessage,
    sendPickedMedia,
  ])

  const sendPastedImage = useCallback(
    (image: Parameters<typeof toPickedImage>[0]) => {
      if (!isConnected) {
        Alert.alert('提示', '网络连接断开，请稍后重试')
        return
      }
      sendPickedMedia([toPickedImage(image)])
    },
    [isConnected, sendPickedMedia]
  )

  const handleSendMessage = useCallback(() => {
    if (!inputText.trim()) return

    if (!isConnected) {
      Alert.alert('提示', '网络连接断开，请稍后重试')
      return
    }

    const payload: SendMessagePayload = {
      destination: groupId,
      source: currentUserId,
      dtype: 'group',
      ctype: 'text',
      text: buildOutgoingText(inputText.trim(), lastTextSignature),
      id: uuidv4(),
      ...(quotedMessage?.id ? { quoteId: quotedMessage.id } : {}),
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
    clearDraft()
    setQuotedMessage(null)

    setTimeout(() => {
      flashListRef.current?.scrollToEnd({ animated: true })
    }, 100)
  }, [
    inputText,
    isConnected,
    groupId,
    currentUserId,
    dispatch,
    sendMessage,
    quotedMessage,
    clearDraft,
    lastTextSignature,
  ])

  const handleSendText = useCallback(
    (content: string) => {
      const text = content.trim()
      if (!text) return
      if (!isConnected) {
        Alert.alert('提示', '网络连接断开，请稍后重试')
        return
      }
      const payload: SendMessagePayload = {
        destination: groupId,
        source: currentUserId,
        dtype: 'group',
        ctype: 'text',
        text: buildOutgoingText(text, lastTextSignature),
        id: uuidv4(),
        ...(quotedMessage?.id ? { quoteId: quotedMessage.id } : {}),
      }
      dispatch(
        addMessage({
          createdAt: Math.floor(Date.now() / 1000),
          ...payload,
        })
      )
      sendMessage(payload)
      setQuotedMessage(null)
      setTimeout(() => {
        flashListRef.current?.scrollToEnd({ animated: true })
      }, 100)
    },
    [isConnected, groupId, currentUserId, dispatch, sendMessage, quotedMessage, lastTextSignature]
  )

  const handleSendVoice = useCallback(
    async ({ uri, duration }: VoiceSendPayload) => {
      if (!isConnected) {
        Alert.alert('提示', '网络连接断开，请稍后重试')
        return
      }
      const messageId = uuidv4()
      const ext = uri.split('.').pop()?.split('?')[0] || 'wav'
      const name = `voice-${Date.now()}.${ext}`
      const mime = ext === 'caf' ? 'audio/x-caf' : 'audio/wav'
      const quoteId = quotedMessage?.id
      dispatch(
        addMessage({
          id: messageId,
          createdAt: Math.floor(Date.now() / 1000),
          destination: groupId,
          source: currentUserId,
          dtype: 'group',
          ctype: 'voice',
          voice: { url: uri, duration },
          uploadStatus: 'uploading',
          uploadProgress: 0,
          ...(quoteId ? { quoteId } : {}),
        })
      )
      if (quoteId) setQuotedMessage(null)
      setTimeout(() => flashListRef.current?.scrollToEnd({ animated: true }), 80)

      const patchBase = {
        id: messageId,
        dtype: 'group' as const,
        destination: groupId,
        source: currentUserId,
      }
      try {
        const uploadResult = await uploadFileWithProgress({
          file: { uri, name, type: mime } as any,
          token,
          onProgress: () => {},
        })
        const shareResult = await createShareFile({
          body: {
            fileId: uploadResult.data.fileId,
            groupId,
          },
        }).unwrap()
        const fileDataResult = await getSharedFile({
          sharedId: shareResult.data.sharedId,
        })
        const voice = { url: fileDataResult.data.data.url as string, duration }
        dispatch(
          updateMessage({
            ...patchBase,
            patch: { uploadStatus: 'done', uploadProgress: 100, voice },
          })
        )
        sendMessage({
          id: messageId,
          destination: groupId,
          source: currentUserId,
          dtype: 'group',
          ctype: 'voice',
          voice,
          ...(quoteId ? { quoteId } : {}),
        })
      } catch (err) {
        __DEV__ && console.warn('[upload] 语音上传异常:', err)
        dispatch(updateMessage({ ...patchBase, patch: { uploadStatus: 'failed' } }))
        Toast.show({ type: 'error', text2: '语音发送失败' })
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
      quotedMessage,
    ]
  )

  const toggleVoiceInput = () => {
    Keyboard.dismiss()
    setShowKeyboard(!showKeyboard)
    setShowEmojiPanel(false)
    setShowMorePanel(false)
    scrollListToBottom(true)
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
    scrollListToBottom(true)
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
    scrollListToBottom(true)
  }

  const handleVoicePress = () => {
    if (showKeyboard) {
      toggleVoiceInput()
    } else {
      setShowKeyboard(true)
      setShowEmojiPanel(false)
      setShowMorePanel(false)
      scrollListToBottom(true)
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
        holdScrollPosition()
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
        enabled={!accessoryOpen}
        className="flex-1 bg-white"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <MessageActionMenuProvider onTextSelectingChange={setTextSelecting}>
          <View className="flex-1">
            <FlashList
              ref={flashListRef}
              data={messages}
              scrollEnabled={!textSelecting}
              extraData={`${messages.map(m => `${m.id}:${m.uploadStatus ?? ''}:${m.uploadProgress ?? ''}:${m.extra ?? ''}`).join('|')}|${memberNameMap.size}|${memberAvatarMap.size}|${highlightId ?? ''}`}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <MessageBubble
                  message={item}
                  currentUserId={currentUserId}
                  currentUserAvatar={currentUserAvatar}
                  senderAvatar={memberAvatarMap.get(String(item.source)) || ''}
                  allMessages={messages}
                  senderName={memberNameMap.get(String(item.source)) || '群成员'}
                  getSenderName={userId =>
                    userId === currentUserId ? '我' : memberNameMap.get(String(userId)) || '群成员'
                  }
                  onQuote={handleQuote}
                  onLocateQuote={handleLocateQuote}
                  onAvatarPress={() => {
                    holdScrollPosition()
                    const isMine = item.source === currentUserId
                    const memberId = String(item.source)
                    router.push({
                      pathname: `/friendDetail/${isMine ? currentUserId : memberId}`,
                      params: {
                        displayName: isMine
                          ? userInfo?.displayName || '我'
                          : memberNameMap.get(memberId) || '群成员',
                        avatar: isMine ? currentUserAvatar : memberAvatarMap.get(memberId) || '',
                        returnGroupId: String(groupId),
                        returnGroupName: groupInfo.name,
                        returnGroupAvatar: groupInfo.avatar,
                      },
                    })
                  }}
                  highlighted={highlightId != null && String(item.id) === highlightId}
                />
              )}
              onScrollToIndexFailed={({ index }) => {
                flashListRef.current?.scrollToOffset({
                  offset: Math.max(0, index * 80),
                  animated: true,
                })
              }}
              estimatedItemSize={80}
              scrollsToTop={false}
              style={{ flex: 1 }}
              onLayout={() => {
                if (!pinKeyboardRef.current || blockHistoryRef.current || skipBottomScroll.current)
                  return
                requestAnimationFrame(() => {
                  if (
                    !pinKeyboardRef.current ||
                    blockHistoryRef.current ||
                    skipBottomScroll.current
                  )
                    return
                  stickToBottomRef.current = true
                  flashListRef.current?.scrollToEnd({ animated: false })
                })
              }}
              contentContainerStyle={{
                paddingTop: 10,
                paddingBottom: 10,
              }}
              onScroll={event => {
                const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent
                offsetRef.current = contentOffset.y
                if (!userDraggedRef.current || blockHistoryRef.current) return
                if (pinKeyboardRef.current) {
                  stickToBottomRef.current = true
                  return
                }
                const distanceFromBottom =
                  contentSize.height - layoutMeasurement.height - contentOffset.y
                stickToBottomRef.current = distanceFromBottom < 120
              }}
              scrollEventThrottle={64}
              onScrollBeginDrag={() => {
                userDraggedRef.current = true
                pinKeyboardRef.current = false
                inputRef.current?.blur()
              }}
              onStartReached={() => {
                if (blockHistoryRef.current) return
                handleLoadOlder()
              }}
              onStartReachedThreshold={0.1}
              onContentSizeChange={() => {
                if (blockHistoryRef.current) {
                  flashListRef.current?.scrollToOffset({
                    offset: offsetRef.current,
                    animated: false,
                  })
                  return
                }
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

            <View
              className="bg-white px-4 py-2"
              style={{
                paddingBottom:
                  Platform.OS === 'android' && (accessoryOpen || keyboardShown) ? 8 : 40,
                marginBottom:
                  Platform.OS === 'android' && keyboardShown && !accessoryOpen ? keyboardHeight : 0,
              }}
            >
              {quotedMessage ? (
                <QuoteDraftBar
                  message={quotedMessage}
                  senderName={
                    quotedMessage.source === currentUserId
                      ? '我'
                      : memberNameMap.get(String(quotedMessage.source)) || '群成员'
                  }
                  onClear={() => setQuotedMessage(null)}
                />
              ) : null}
              <ChatComposer
                ref={inputRef}
                value={inputText}
                onChangeText={setInputText}
                onSend={handleSendMessage}
                onSendText={handleSendText}
                onSendVoice={handleSendVoice}
                onSendPastedImage={sendPastedImage}
                showKeyboard={showKeyboard}
                onVoicePress={handleVoicePress}
                onEmojiPress={toggleEmojiPanel}
                onMorePress={toggleMorePanel}
                onFocus={() => {
                  setIsManuallyDismissKeyboard(false)
                  setShowKeyboard(true)
                  setShowEmojiPanel(false)
                  setShowMorePanel(false)
                  if (stickToBottomRef.current) return
                  stickToBottomRef.current = true
                  scrollListToBottom(true)
                  setTimeout(() => {
                    stickToBottomRef.current = true
                    flashListRef.current?.scrollToEnd({ animated: false })
                  }, 280)
                }}
                onBlur={() => {
                  if (!isManuallyDismissKeyboard) {
                    setShowEmojiPanel(false)
                    setShowMorePanel(false)
                  }
                  setIsManuallyDismissKeyboard(false)
                }}
              />

              {showEmojiPanel && (
                <View className="bg-white py-2" style={{ height: panelHeight }}>
                  <ScrollView
                    style={{ flex: 1 }}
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
                <View className="bg-white py-6" style={{ height: panelHeight }}>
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
        </MessageActionMenuProvider>
      </KeyboardAvoidingView>
    </>
  )
}
