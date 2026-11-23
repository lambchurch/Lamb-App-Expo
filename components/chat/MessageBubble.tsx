import dayjs from 'dayjs'
import * as Clipboard from 'expo-clipboard'
import { Image } from 'expo-image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { View, Text, Pressable } from 'react-native'
import Toast from 'react-native-toast-message'

import { useMessageActionMenu } from './MessageActionMenu'
import FileMessage from './messages/FileMessage'
import LinkMessage from './messages/LinkMessage'
import MediaMessage from './messages/MediaMessage'
import TextMessage from './messages/TextMessage'
import VoiceMessage from './messages/VoiceMessage'

import { useTextCipherVersion } from '@/hooks/useOrgAesKey'
import { useAppSelector } from '@/hooks/useRedux'
import { textMessageBody } from '@/services/text-cipher'
import { WSMessage, getMessagePreview } from '@/types/message'
import { chatImageUrl, copyChatImageToClipboard, isCopyableChatImage } from '@/utils/clipboardImage'

interface Props {
  message: WSMessage
  currentUserId: number
  currentUserAvatar?: string
  /** 私聊对方头像；群聊为该条消息发送者头像 */
  senderAvatar?: string
  friendAvatar?: string
  /** 所有消息列表，用于查找引用消息 */
  allMessages?: WSMessage[]
  /** 群聊对方昵称，仅左侧消息展示 */
  senderName?: string
  getSenderName?: (userId: number) => string
  onQuote?: (message: WSMessage) => void
  onLocateQuote?: (quoteId: string) => void
  onAvatarPress?: () => void
  highlighted?: boolean
}

const DEFAULT_AVATAR = require('@/assets/images/friends.png')

export default function MessageBubble({
  message,
  currentUserId,
  currentUserAvatar,
  senderAvatar,
  friendAvatar,
  allMessages,
  senderName,
  getSenderName,
  onQuote,
  onLocateQuote,
  onAvatarPress,
  highlighted,
}: Props) {
  const isMine = message.source === currentUserId
  const cipherVersion = useTextCipherVersion()
  const plainText = useMemo(() => textMessageBody(message.text), [message.text, cipherVersion])
  const avatarUri = isMine ? currentUserAvatar : senderAvatar || friendAvatar
  const bubbleRef = useRef<View>(null)
  const quoteRef = useRef<View>(null)
  const selectedTextRef = useRef(plainText)
  const { open, close, setTextSelecting } = useMessageActionMenu()
  const [selecting, setSelecting] = useState(false)
  useEffect(() => {
    if (!selecting) return
    setTextSelecting(true)
    return () => setTextSelecting(false)
  }, [selecting, setTextSelecting])

  const token = useAppSelector((state: any) => state.user.token)
  const copyableImage = isCopyableChatImage(message)

  const quotedMessage = useMemo(() => {
    if (!message.quoteId || !allMessages) return null
    const quoteId = String(message.quoteId)
    return allMessages.find(m => String(m.id) === quoteId) || null
  }, [message.quoteId, allMessages])

  const quotedName = quotedMessage
    ? getSenderName?.(quotedMessage.source) || (quotedMessage.source === currentUserId ? '我' : '')
    : ''

  const timeText = dayjs(message.createdAt * 1000).format('MM-DD HH:mm')

  const handleCopy = useCallback(async () => {
    close()
    setSelecting(false)
    if (copyableImage) {
      const url = chatImageUrl(message)
      if (!url) return
      try {
        await copyChatImageToClipboard(url, token ? { 'X-Token': String(token) } : undefined)
        Toast.show({ type: 'success', text2: '已复制' })
      } catch {
        Toast.show({ type: 'error', text2: '复制失败' })
      }
      return
    }
    const text = selectedTextRef.current || plainText
    if (!text) return
    try {
      await Clipboard.setStringAsync(text)
      Toast.show({ type: 'success', text2: '已复制' })
    } catch {
      Toast.show({ type: 'error', text2: '复制失败' })
    }
  }, [close, copyableImage, message, plainText, token])

  const handleQuote = useCallback(() => {
    close()
    setSelecting(false)
    onQuote?.(message)
  }, [close, message, onQuote])

  const locateOriginal = useCallback(() => {
    close()
    const quoteId = message.quoteId
    if (quoteId) onLocateQuote?.(String(quoteId))
  }, [close, message.quoteId, onLocateQuote])

  const openQuoteMenu = () => {
    quoteRef.current?.measureInWindow((x, y, width, height) => {
      open({
        anchor: { x, y, width, height },
        showLocate: true,
        onLocate: locateOriginal,
        onClose: () => {},
      })
    })
  }

  const handleSelectionChange = useCallback(
    (start: number, end: number) => {
      const content = plainText
      selectedTextRef.current = start < end ? content.slice(start, end) : content
    },
    [plainText]
  )

  const openMenu = () => {
    if (message.uploadStatus === 'uploading') return
    bubbleRef.current?.measureInWindow((x, y, width, height) => {
      const isText = message.ctype === 'text'
      selectedTextRef.current = plainText
      if (isText) setSelecting(true)
      open({
        anchor: { x, y, width, height },
        showCopy: isText || copyableImage,
        showQuote: true,
        onCopy: handleCopy,
        onQuote: handleQuote,
        onClose: () => setSelecting(false),
      })
    })
  }

  const renderContent = () => {
    switch (message.ctype) {
      case 'text':
        return (
          <TextMessage
            message={message}
            isMine={isMine}
            selecting={selecting}
            onSelectionChange={handleSelectionChange}
          />
        )
      case 'voice':
        return <VoiceMessage message={message} isMine={isMine} onLongPress={openMenu} />
      case 'media':
        return (
          <MediaMessage
            message={message}
            isMine={isMine}
            onLongPress={openMenu}
            allMessages={allMessages}
          />
        )
      case 'file':
        return <FileMessage message={message} isMine={isMine} onLongPress={openMenu} />
      case 'link':
        return <LinkMessage message={message} isMine={isMine} onLongPress={openMenu} />
      default:
        return <Text className="text-gray-400 text-sm">[不支持的消息类型]</Text>
    }
  }

  const isCard = message.ctype === 'media' || message.ctype === 'file'
  const bubbleBody = (
    <View
      ref={bubbleRef}
      className={
        isCard
          ? 'rounded-xl overflow-hidden'
          : `px-4 py-3 rounded-xl ${isMine ? 'bg-[#1677FF]' : 'bg-[#F5F5F5]'}`
      }
    >
      {renderContent()}
    </View>
  )

  const quoteBlock = message.quoteId ? (
    <Pressable onLongPress={openQuoteMenu} delayLongPress={350} onPress={locateOriginal}>
      <View ref={quoteRef} className="mt-1 px-2.5 py-1.5 rounded-md bg-[#EDEDED] self-stretch">
        <Text className="text-[13px] leading-5 text-[#888]" numberOfLines={2}>
          {quotedMessage
            ? `${quotedName ? `${quotedName}：` : ''}${getMessagePreview(quotedMessage)}`
            : '引用内容已删除'}
        </Text>
      </View>
    </Pressable>
  ) : null

  return (
    <View
      className={`flex-row px-4 py-2 ${isMine ? 'flex-row-reverse' : ''} ${
        highlighted ? 'bg-[#D9F0FF]' : ''
      }`}
    >
      <Pressable onPress={onAvatarPress} disabled={!onAvatarPress}>
        <Image
          source={avatarUri ? { uri: avatarUri, width: 80, height: 80 } : DEFAULT_AVATAR}
          placeholder={DEFAULT_AVATAR}
          style={{ width: 45, height: 45, borderRadius: 8 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={avatarUri || `${message.source}`}
        />
      </Pressable>

      <View className={`max-w-[70%] mx-3 ${isMine ? 'items-end' : 'items-start'}`}>
        {!isMine && senderName ? (
          <Text className="text-xs text-[#888] mb-1 px-0.5" numberOfLines={1}>
            {senderName}
          </Text>
        ) : null}
        <Pressable
          onLongPress={openMenu}
          delayLongPress={350}
          disabled={selecting}
          pointerEvents={selecting ? 'box-none' : 'auto'}
        >
          {bubbleBody}
        </Pressable>
        {quoteBlock}

        <Text className="text-[10px] text-gray-400 mt-1 px-1">{timeText}</Text>
      </View>
    </View>
  )
}
