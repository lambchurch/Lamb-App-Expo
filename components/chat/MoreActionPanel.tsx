import { Image } from 'expo-image'
import { Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native'

export type MoreAction = 'album' | 'camera' | 'file' | 'voiceCall' | 'live'

const actions: {
  key: MoreAction
  label: string
  icon: number
  width: number
  height: number
}[] = [
  {
    key: 'album',
    label: '相册',
    icon: require('@/assets/images/icon-images.png'),
    width: 28,
    height: 25,
  },
  {
    key: 'camera',
    label: '相机',
    icon: require('@/assets/images/icon-camera.png'),
    width: 26,
    height: 26,
  },
  {
    key: 'file',
    label: '文件',
    icon: require('@/assets/images/icon-folder.png'),
    width: 28,
    height: 25,
  },
  {
    key: 'voiceCall',
    label: '语音通话',
    icon: require('@/assets/images/icon-phone.png'),
    width: 28,
    height: 25,
  },
  {
    key: 'live',
    label: '发送直播',
    icon: require('@/assets/images/icon-play-circle.png'),
    width: 28,
    height: 25,
  },
]

type MoreActionPanelProps = {
  onSelect: (action: MoreAction) => void
  style?: StyleProp<ViewStyle>
}

export default function MoreActionPanel({ onSelect, style }: MoreActionPanelProps) {
  return (
    <View className="bg-white py-6" style={style}>
      <View className="flex-row flex-wrap justify-space-between">
        {actions.map(action => (
          <TouchableOpacity
            key={action.key}
            className="items-center mb-4"
            style={{ width: '25%' }}
            onPress={() => onSelect(action.key)}
          >
            <View
              className="bg-[#F5F5F5] rounded-2xl items-center justify-center mb-2"
              style={{ width: 60, height: 60 }}
            >
              <Image source={action.icon} style={{ width: action.width, height: action.height }} />
            </View>
            <Text className="text-xs text-[#9B9B9B]">{action.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  )
}
