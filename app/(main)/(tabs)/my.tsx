import { Stack, useRouter } from 'expo-router'
import { Image, TouchableOpacity, View, Text } from 'react-native'

import { LoginBtn, ShowWrapper } from '@/components'
import { screenOptionsHasTitle } from '@/utils'

export default function StartScreen() {
  const router = useRouter()
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '我的',
        }}
      />
      <View className="flex-1 items-center justify-center">
        <TouchableOpacity onPress={() => router.push('/login')}>
          <Text>登出</Text>
        </TouchableOpacity>
      </View>
      {/* <ShowWrapper
        error={error}
        isError={isError}
        refetch={refetch}
        isFetching={isFetching}
        isSuccess={isSuccess}
        type="detail"
      /> */}
    </>
  )
}
