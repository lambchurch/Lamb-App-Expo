import { Link, Stack, useRouter } from 'expo-router'
import { Text, View, Image, TouchableOpacity } from 'react-native'

import Icons from '@/components/common/Icons'

export default function RouterbackButton(props) {
  const { isText = true } = props
  const router = useRouter()
  if (router.canGoBack()) {
    return (
      <TouchableOpacity
        onPress={() => router.back()}
        className="h-5 w-10 items-center justify-center"
      >
        {isText ? (
          <Text style={{ fontSize: 20, color: '#000' }}>返回</Text>
        ) : (
          <Icons.AntDesign name="left" size={20} className="icon text-black" />
        )}
      </TouchableOpacity>
    )
  }
}
