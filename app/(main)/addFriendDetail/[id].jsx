import { FlashList } from '@shopify/flash-list'
import { LinearGradient } from 'expo-linear-gradient'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import {
  Image,
  TouchableOpacity,
  View,
  Text,
  TextInput,
  Dimensions,
  ScrollView,
} from 'react-native'

import { LoginBtn, ShowWrapper, RouterbackButton, SubmitModalBtn } from '@/components'
import Icons from '@/components/common/Icons'
import { screenOptionsHasTitleBack } from '@/utils'

export default function addFriendDetail() {
  const router = useRouter()
  const [isShowRemark, setIsShowRemark] = useState(false)
  const { id } = useLocalSearchParams()
  const isLoading = useState(false)
  console.log('id', id)
  const remarkChange = () => {
    setIsShowRemark(!isShowRemark)
  }
  const submit = () => {
    console.log('submit')
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '',
        }}
      />
      <ScrollView className="bg-white">
        <View className="flex justify-center items-center bg-white py-4">
          <Image
            source={require('@/assets/images/friends.png')} // 静态资源路径
            style={{ width: 80, height: 80 }}
            className="inline-block  mb-4"
          />
          <Text className="font-bold text-xl ">特仑苏之名</Text>
        </View>
        <ScrollView className="bg-[#F3F3F3] mx-10 h-40 rounded-xl p-3">
          <Text className="text-sm  ">你好，我是不素之霸，快加我好友</Text>
        </ScrollView>
      <View className="bg-white h-2/6 px-10 pt-10">
        <LoginBtn
          onPress={() => {}}
          className="mt-2 bg-[#1677FF] rounded-xl"
          textClassName="text-white"
        >
          同意
        </LoginBtn>
        <LoginBtn onPress={() => {}} className="mt-5 bg-transparent" textClassName="text-[#FF3030]">
          拒绝
        </LoginBtn>
      </View>
      </ScrollView>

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
