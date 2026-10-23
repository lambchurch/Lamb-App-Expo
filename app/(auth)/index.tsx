import { Image } from 'expo-image'
import { Stack, useRouter } from 'expo-router'
import { TouchableOpacity, View } from 'react-native'

import { LoginBtn } from '@/components'
import { screenDefaultOptions } from '@/utils'

export default function StartScreen() {
  const router = useRouter()
  return (
    <>
      <Stack.Screen
        options={{
          ...screenDefaultOptions,
        }}
      />
      <View className="bg-white flex items-center justify-center h-4/6">
        <Image
          source={require('@/assets/images/start.png')} // 静态资源路径
          style={{ width: 330, height: 216 }}
          contentFit="cover"
          className="inline-block"
        />
      </View>
      <View className="bg-white h-2/6 px-10 pt-10">
        <LoginBtn
          onPress={() => router.replace('/login')}
          className="mt-5 bg-[#1A77F2]"
          textClassName="text-white"
        >
          登陆账号
        </LoginBtn>
        <LoginBtn onPress={() => {}} className="mt-5 bg-transparent" textClassName="text-[#848484]">
          退出应用
        </LoginBtn>
      </View>
    </>
  )
}
