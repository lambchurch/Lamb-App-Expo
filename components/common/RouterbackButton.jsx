import { Link, Stack, useRouter } from 'expo-router'
import { Text, View, Image, TouchableOpacity } from 'react-native'

export default function RouterbackButton() {
  const router = useRouter()
  if (router.canGoBack()) {
    return (
      <TouchableOpacity onPress={() => router.back()}>
        <Text style={{ fontSize: 20, color: '#000' }}>返回</Text>
      </TouchableOpacity>
    )
  }
}
