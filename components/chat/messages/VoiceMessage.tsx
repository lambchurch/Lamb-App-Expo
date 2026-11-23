import { useEffect, useState } from 'react'
import { View, Text, TouchableOpacity, useWindowDimensions } from 'react-native'

import { subscribeVoicePlayback, toggleVoicePlayback } from './voicePlayback'

import Icons from '@/components/common/Icons'
import { useAppSelector } from '@/hooks/useRedux'
import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  onLongPress?: () => void
}

const FONT_SCALE_CAP = 1.6

export default function VoiceMessage({ message, isMine, onLongPress }: Props) {
  const { fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, FONT_SCALE_CAP)
  const iconSize = Math.round(22 * scale)
  const barHeight = Math.max(4, Math.round(6 * scale))
  const durationSize = Math.round(16 * scale)
  const gap = Math.round(8 * scale)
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
      style={{
        minWidth: Math.round((96 + Math.min(duration * 4, 160)) * scale),
        minHeight: Math.round(28 * scale),
      }}
    >
      <Icons.Ionicons
        name={isPlaying ? 'pause' : 'play'}
        size={iconSize}
        color={isMine ? '#fff' : '#1677FF'}
      />
      <View className="flex-1 flex-row items-center" style={{ marginLeft: gap }}>
        <View
          className={`flex-1 rounded-full overflow-hidden ${isMine ? 'bg-white/40' : 'bg-blue-100'}`}
          style={{ height: barHeight }}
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
      <Text
        allowFontScaling={false}
        style={{
          marginLeft: gap,
          fontSize: durationSize,
          lineHeight: Math.round(22 * scale),
          color: isMine ? 'rgba(255,255,255,0.85)' : '#6b7280',
        }}
      >
        {formatDuration(duration)}
      </Text>
    </TouchableOpacity>
  )
}
