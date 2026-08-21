import { Stack, useRouter } from 'expo-router'
import { Image, TouchableOpacity, View } from 'react-native'

import { LoginBtn, ShowWrapper } from '@/components'
import { screenOptionsHasTitle } from '@/utils'

export default function StartScreen() {
  const router = useRouter()
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '发现',
        }}
      />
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
