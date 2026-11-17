import { useState } from 'react'
import {
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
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

const FONT_SCALE_CAP = 1.6
const EMOJI_FONT = 30
const CELL_PAD = 8

export default function EmojiPanel({
  onSelect,
  style,
  keyboardShouldPersistTaps,
}: EmojiPanelProps) {
  const { width: windowWidth, fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, FONT_SCALE_CAP)
  const emojiSize = Math.round(EMOJI_FONT * scale)
  const minCell = emojiSize + CELL_PAD
  const [width, setWidth] = useState(0)
  const available = width > 0 ? width : windowWidth
  const columns = Math.max(1, Math.floor(available / minCell))
  const itemWidth = width > 0 ? width / columns : `${100 / columns}%`

  return (
    <View className="bg-white py-2" style={style}>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        contentContainerStyle={{ paddingHorizontal: 2 }}
      >
        <View
          className="flex-row flex-wrap"
          style={{ width: '100%' }}
          onLayout={event => {
            const next = event.nativeEvent.layout.width
            if (next > 0 && next !== width) setWidth(next)
          }}
        >
          {emojis.map((emoji, index) => (
            <TouchableOpacity
              key={`${emoji}-${index}`}
              onPress={() => onSelect(emoji)}
              style={{
                width: itemWidth,
                height: minCell,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text allowFontScaling={false} style={{ fontSize: emojiSize }}>
                {emoji}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  )
}
