import { View, Text, TouchableOpacity } from 'react-native'

import Icons from '@/components/common/Icons'
import { useTextCipherVersion } from '@/hooks/useOrgAesKey'
import { WSMessage, getMessagePreview } from '@/types/message'

interface Props {
  message: WSMessage
  senderName: string
  onClear: () => void
}

export default function QuoteDraftBar({ message, senderName, onClear }: Props) {
  useTextCipherVersion()
  return (
    <View className="flex-row items-center mx-1 mb-2 px-3 py-2 rounded-lg bg-[#f0f0f0]">
      <View className="w-[3px] h-9 bg-[#c8c8c8] rounded-full mr-2" />
      <View className="flex-1">
        <Text className="text-xs text-[#666]" numberOfLines={1}>
          {senderName}
        </Text>
        <Text className="text-xs text-[#999] mt-0.5" numberOfLines={1}>
          {getMessagePreview(message)}
        </Text>
      </View>
      <TouchableOpacity onPress={onClear} hitSlop={10}>
        <Icons.Ionicons name="close-circle" size={18} color="#bbb" />
      </TouchableOpacity>
    </View>
  )
}
