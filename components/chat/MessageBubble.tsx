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
  /** 所有消息列表，用于查找引用消息 */
  allMessages?: WSMessage[]
}

export default function MessageBubble({ message, currentUserId, allMessages }: Props) {
  const isMine = message.source === currentUserId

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
          isMine ? require('@/assets/images/user.png') : require('@/assets/images/friends.png')
        }
        style={{ width: 40, height: 40 }}
        className="rounded-lg"
      />

      {/* 消息主体 */}
      <View className={`max-w-[70%] mx-3 ${isMine ? 'items-end' : 'items-start'}`}>
        {/* 气泡：media 类型不展示 padding 和背景色 */}
        <View
          className={
            message.ctype === 'media'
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
