import { useState } from 'react'
import { View, Text, TouchableOpacity } from 'react-native'

import Icons from '@/components/common/Icons'
import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  onLongPress?: () => void
}

export default function VoiceMessage({ message, isMine, onLongPress }: Props) {
  const [isPlaying, setIsPlaying] = useState(false)
  const duration = message.voice?.duration ?? 0

  const formatDuration = (seconds: number) => {
    const min = Math.floor(seconds / 60)
    const sec = seconds % 60
    return min > 0 ? `${min}:${sec.toString().padStart(2, '0')}` : `${sec}"`
  }

  const handlePlay = () => {
    setIsPlaying(!isPlaying)
    // TODO: 实际播放语音
    console.log('Play voice:', message.voice?.url)
  }

  return (
    <TouchableOpacity
      onPress={handlePlay}
      onLongPress={onLongPress}
      delayLongPress={350}
      className="flex-row items-center"
      style={{ minWidth: 80 + Math.min(duration * 3, 150) }}
    >
      <Icons.Ionicons
        name={isPlaying ? 'pause' : 'play'}
        size={20}
        color={isMine ? '#fff' : '#1677FF'}
      />
      <View className="flex-1 ml-2 flex-row items-center">
        <View className={`flex-1 h-1 rounded-full ${isMine ? 'bg-white/50' : 'bg-blue-200'}`} />
      </View>
      <Text className={`ml-2 text-xs ${isMine ? 'text-white/80' : 'text-gray-500'}`}>
        {formatDuration(duration)}
      </Text>
    </TouchableOpacity>
  )
}
