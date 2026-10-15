import { useRouter } from 'expo-router'
import { Pressable, Text } from 'react-native'

import Icons from '@/components/common/Icons'

export default function RouterbackButton(props) {
  const { isText = true } = props
  const router = useRouter()
  if (!router.canGoBack()) return null

  return (
    <Pressable onPress={() => router.back()} hitSlop={12} className="h-5 w-10 items-center justify-center">
      {isText ? (
        <Text style={{ fontSize: 20, color: '#000' }}>返回</Text>
      ) : (
        <Icons.AntDesign name="left" size={20} className="icon text-black" />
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
