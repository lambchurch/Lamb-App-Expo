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
import { useProcessFriendsRequestMutation } from '@/services'
import { screenOptionsHasTitleBack } from '@/utils'

export default function addFriendDetail() {
  const router = useRouter()
  const { id, displayName, avatar, remark } = useLocalSearchParams()
  const [processFriends, { data, isSuccess, isError, isLoading, error }] =
    useProcessFriendsRequestMutation()
  const submit = type => {
    console.log('submit')
    processFriends(
      {
        body: {
          requestId: Number(id),
          result: type,
        },
      },
      {
        onSuccess: data => {
          if (data.code === 20000) {
            router.back()
          }
        },
        onError: error => {
          console.error('操作失败:', error)
        },
      }
    )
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
            source={avatar ? { uri: avatar } : require('@/assets/images/friends.png')} // 静态资源路径
            style={{ width: 80, height: 80, borderRadius: 20 }}
            className="inline-block  mb-4"
          />
          <Text className="font-bold text-xl ">{displayName || '未知用户'}</Text>
        </View>
        <ScrollView className="bg-[#F3F3F3] mx-10 h-40 rounded-xl p-3">
          <Text className="text-sm  ">{remark}</Text>
        </ScrollView>
        <View className="bg-white h-2/6 px-10 pt-10">
          <LoginBtn
            onPress={() => {
              submit(1)
            }}
            className="mt-2 bg-[#1677FF] rounded-xl"
            textClassName="text-white"
          >
            同意
          </LoginBtn>
          <LoginBtn
            onPress={() => {
              submit(-2)
            }}
            className="mt-5 bg-transparent"
            textClassName="text-[#FF3030]"
          >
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
