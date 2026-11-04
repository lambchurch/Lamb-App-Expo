import { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity } from 'react-native'

import { subscribeVoicePlayback, toggleVoicePlayback } from './voicePlayback'

import Icons from '@/components/common/Icons'
import { useAppSelector } from '@/hooks/useRedux'
import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  onLongPress?: () => void
}

export default function VoiceMessage({ message, isMine, onLongPress }: Props) {
  const duration = message.voice?.duration ?? 0
  const voiceId = message.id || message.voice?.url || ''
  const voiceUrl = message.voice?.url || ''
  const token = useAppSelector((state: any) => state.user?.token)
  const [isPlaying, setIsPlaying] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    return subscribeVoicePlayback(state => {
      const mine = state.id === voiceId
      setIsPlaying(mine && state.playing)
      setProgress(mine ? state.progress : 0)
    })
  }, [voiceId])

  const formatDuration = (seconds: number) => {
    const total = Math.max(0, Math.round(seconds))
    const min = Math.floor(total / 60)
    const sec = total % 60
    return min > 0 ? `${min}:${sec.toString().padStart(2, '0')}` : `${sec}"`
  }

  return (
    <TouchableOpacity
      onPress={() => {
        const headers =
          voiceUrl.startsWith('http') && token ? { 'X-Token': String(token) } : undefined
        toggleVoicePlayback(voiceId, voiceUrl, headers)
      }}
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
        <View
          className={`flex-1 h-1 rounded-full overflow-hidden ${isMine ? 'bg-white/40' : 'bg-blue-100'}`}
        >
          <View
            style={{
              width: `${Math.round(progress * 100)}%`,
              height: '100%',
              borderRadius: 999,
              backgroundColor: isMine ? '#fff' : '#1677FF',
            }}
          />
        </View>
      </View>
      <Text className={`ml-2 text-xs ${isMine ? 'text-white/80' : 'text-gray-500'}`}>
        {formatDuration(duration)}
      </Text>
    </TouchableOpacity>
  )
}
