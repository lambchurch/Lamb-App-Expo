import { useRouter } from 'expo-router'
import { Pressable, Text, useWindowDimensions } from 'react-native'

import Icons from '@/components/common/Icons'

export default function RouterbackButton(props) {
  const { isText = true } = props
  const router = useRouter()
  const { fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, 1.6)
  if (!router.canGoBack()) return null

  return (
    <Pressable
      onPress={() => router.back()}
      hitSlop={12}
      className="items-center justify-center"
      style={{ minWidth: 48, height: 44, paddingHorizontal: 4 }}
    >
      {isText ? (
        <Text style={{ fontSize: 17, color: '#000' }}>返回</Text>
      ) : (
        <Icons.AntDesign name="left" size={Math.round(20 * scale)} className="icon text-black" />
      )}
    </Pressable>
  )
}

/** iOS 26 导航栏关闭玻璃底，配合 unstable_headerLeftItems 使用 */
export function headerBackButtonItems(isText = true) {
  return [
    {
      type: 'custom',
      hidesSharedBackground: true,
      element: <RouterbackButton isText={isText} />,
    },
  ]
}
