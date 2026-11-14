import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'

import { emojis } from '@/components/emojis'

type EmojiPanelProps = {
  onSelect: (emoji: string) => void
  style?: StyleProp<ViewStyle>
  keyboardShouldPersistTaps?: 'always' | 'handled' | 'never'
}

export default function EmojiPanel({
  onSelect,
  style,
  keyboardShouldPersistTaps,
}: EmojiPanelProps) {
  return (
    <View className="bg-white py-2" style={style}>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        contentContainerStyle={{ paddingHorizontal: 2 }}
      >
        <View className="flex-row flex-wrap" style={{ width: '100%' }}>
          {emojis.map((emoji, index) => (
            <TouchableOpacity
              key={`${emoji}-${index}`}
              className="p-1"
              onPress={() => onSelect(emoji)}
              style={{
                width: '12.5%',
                aspectRatio: 1,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text className="text-3xl">{emoji}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  )
}
