import { Image } from 'expo-image'
import { View, Text, TouchableOpacity } from 'react-native'

import Icons from '@/components/common/Icons'
import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
}

export default function MediaMessage({ message, isMine }: Props) {
  const media = message.media
  if (!media) return null

  const isVideo = media.mediaType === 'video'

  // 计算缩略图尺寸，限制最大宽度 200
  const maxWidth = 200
  const ratio = media.height / media.width
  const width = Math.min(media.width, maxWidth)
  const height = width * ratio

  return (
    <TouchableOpacity onPress={() => console.log('Preview media:', media.url)}>
      <View style={{ width, height, borderRadius: 12, overflow: 'hidden' }}>
        <Image
          source={{ uri: media.url }}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
        />
        {isVideo && (
          <View
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: [{ translateX: -20 }, { translateY: -20 }],
            }}
          >
            <View className="bg-black/50 rounded-full w-10 h-10 items-center justify-center">
              <Icons.Ionicons name="play" size={22} color="#fff" />
            </View>
          </View>
        )}
      </View>
    </TouchableOpacity>
  )
}
