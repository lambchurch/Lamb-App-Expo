import dayjs from 'dayjs'
import { Image } from 'expo-image'
import { useMemo } from 'react'
import { View, Text } from 'react-native'

import FileMessage from './messages/FileMessage'
import LinkMessage from './messages/LinkMessage'
import MediaMessage from './messages/MediaMessage'
import TextMessage from './messages/TextMessage'
import VoiceMessage from './messages/VoiceMessage'

import { WSMessage } from '@/types/message'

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
}

const DEFAULT_MINE = require('@/assets/images/user.png')
const DEFAULT_OTHER = require('@/assets/images/friends.png')

export default function MessageBubble({
  message,
  currentUserId,
  currentUserAvatar,
  senderAvatar,
  friendAvatar,
  allMessages,
  senderName,
}: Props) {
  const isMine = message.source === currentUserId
  const avatarUri = isMine ? currentUserAvatar : senderAvatar || friendAvatar

  // 查找引用消息
  const quotedMessage = useMemo(() => {
    if (!message.quoteId || !allMessages) return null
    return allMessages.find(m => m.id === message.quoteId) || null
  }, [message.quoteId, allMessages])

  // 格式化时间（addMessage 已统一为秒级时间戳）
  const timeText = dayjs(message.createdAt * 1000).format('MM-DD HH:mm')

  // 根据 ctype 渲染对应内容
  const renderContent = () => {
    switch (message.ctype) {
      case 'text':
        return <TextMessage message={message} isMine={isMine} quotedMessage={quotedMessage} />
      case 'voice':
        return <VoiceMessage message={message} isMine={isMine} />
      case 'media':
        return <MediaMessage message={message} isMine={isMine} />
      case 'file':
        return <FileMessage message={message} isMine={isMine} />
      case 'link':
        return <LinkMessage message={message} isMine={isMine} />
      default:
        return <Text className="text-gray-400 text-sm">[不支持的消息类型]</Text>
    }
  }

  return (
    <View className={`flex-row px-4 py-2 ${isMine ? 'flex-row-reverse' : ''}`}>
      {/* 头像 */}
      <Image
        source={
          avatarUri
            ? { uri: avatarUri, width: 80, height: 80 }
            : isMine
              ? DEFAULT_MINE
              : DEFAULT_OTHER
        }
        placeholder={isMine ? DEFAULT_MINE : DEFAULT_OTHER}
        style={{ width: 40, height: 40, borderRadius: 8 }}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={avatarUri || `${message.source}`}
      />

      {/* 消息主体 */}
      <View className={`max-w-[70%] mx-3 ${isMine ? 'items-end' : 'items-start'}`}>
        {!isMine && senderName ? (
          <Text className="text-xs text-[#888] mb-1 px-0.5" numberOfLines={1}>
            {senderName}
          </Text>
        ) : null}
        {/* 气泡：media / file 自己画卡片，不套蓝灰底 */}
        <View
          className={
            message.ctype === 'media' || message.ctype === 'file'
              ? 'rounded-xl'
              : `px-4 py-3 rounded-xl ${isMine ? 'bg-[#1677FF]' : 'bg-[#F5F5F5]'}`
          }
        >
          {renderContent()}
        </View>

        {/* 时间 */}
        <Text className="text-[10px] text-gray-400 mt-1 px-1">{timeText}</Text>
      </View>
    </View>
  )
}
