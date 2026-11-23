import { View, Text, TouchableOpacity, Linking } from 'react-native'

import Icons from '@/components/common/Icons'
import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  onLongPress?: () => void
}

export default function LinkMessage({ message, isMine, onLongPress }: Props) {
  const link = message.link
  if (!link) return null

  const handleOpen = () => {
    Linking.openURL(link.url).catch(() => {
      console.warn('Cannot open URL:', link.url)
    })
  }

  return (
    <TouchableOpacity
      onPress={handleOpen}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={{ minWidth: 200, maxWidth: 260 }}
    >
      <View className={`rounded-lg overflow-hidden ${isMine ? 'bg-white/10' : 'bg-gray-100'}`}>
        <View className="px-3 py-2.5">
          <View className="flex-row items-center mb-1">
            <Icons.Ionicons name="link" size={14} color={isMine ? '#fff' : '#1677FF'} />
            <Text
              className={`text-sm font-medium ml-1.5 flex-1 ${
                isMine ? 'text-white' : 'text-gray-800'
              }`}
              numberOfLines={2}
            >
              {link.title || link.url}
            </Text>
          </View>
          {link.description ? (
            <Text
              className={`text-xs mt-1 ${isMine ? 'text-white/70' : 'text-gray-500'}`}
              numberOfLines={3}
            >
              {link.description}
            </Text>
          ) : null}
        </View>
        <View className={`px-3 py-1.5 ${isMine ? 'bg-white/10' : 'bg-gray-200/50'}`}>
          <Text
            className={`text-xs ${isMine ? 'text-white/60' : 'text-gray-400'}`}
            numberOfLines={1}
          >
            {link.url}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  )
}
