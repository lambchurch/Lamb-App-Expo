import { Text, View } from 'react-native'

import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  quotedMessage?: WSMessage | null
}

export default function TextMessage({ message, isMine, quotedMessage }: Props) {
  return (
    <View>
      {quotedMessage && (
        <View
          className={`mb-1 px-3 py-1.5 rounded-lg border-l-2 ${
            isMine ? 'bg-blue-600 border-blue-300' : 'bg-gray-200 border-gray-400'
          }`}
        >
          <Text
            className={`text-xs ${isMine ? 'text-blue-100' : 'text-gray-500'}`}
            numberOfLines={2}
          >
            {quotedMessage.text?.content || '[引用消息]'}
          </Text>
        </View>
      )}
      <Text className={`text-base leading-6 ${isMine ? 'text-white' : 'text-[#4D4D4C]'}`}>
        {message.text?.content}
      </Text>
    </View>
  )
}
