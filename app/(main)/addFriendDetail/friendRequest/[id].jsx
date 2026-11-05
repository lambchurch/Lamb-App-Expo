import { Image } from 'expo-image'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import {
  TouchableOpacity,
  View,
  Text,
  TextInput,
  Dimensions,
  ScrollView,
} from 'react-native'

import { LoginBtn, HandleResponse } from '@/components'
import { useUserInfo } from '@/hooks'
import { usePostNewFriendsRequestMutation } from '@/services'
import { screenOptionsHasTitleBack } from '@/utils'
export default function addFriendDetail() {
  const router = useRouter()
  const { userInfo } = useUserInfo()
  const { id, displayName, avatar, returnGroupId, returnGroupName, returnGroupAvatar } =
    useLocalSearchParams()
  const groupReturnId = String(Array.isArray(returnGroupId) ? returnGroupId[0] : returnGroupId || '')
  const myName = userInfo?.displayName || userInfo?.nickname || ''
  const [remark, setRemark] = useState(myName ? `你好，我是${myName}` : '')
  const [remarkEdited, setRemarkEdited] = useState(false)

  useEffect(() => {
    if (!remarkEdited && myName) setRemark(`你好，我是${myName}`)
  }, [myName, remarkEdited])
  console.log('id', id, 'displayName', displayName, avatar)
  const [postNewfriends, { data, isSuccess, isError, isLoading, error }] =
    usePostNewFriendsRequestMutation()

  const remarkChange = value => {
    setRemarkEdited(true)
    setRemark(value)
  }
  const submit = () => {
    postNewfriends({
      body: {
        memberId: Number(id),
        message: remark,
      },
    })
  }
  const onSuccess = () => {
    if (data.code == 20000) {
      if (groupReturnId) {
        router.dismissTo({
          pathname: `/chats/groups/${groupReturnId}`,
          params: {
            name: Array.isArray(returnGroupName) ? returnGroupName[0] : returnGroupName,
            avatar: Array.isArray(returnGroupAvatar) ? returnGroupAvatar[0] : returnGroupAvatar,
          },
        })
        return
      }
      router.replace('/friends')
    }
  }
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '',
        }}
      />
      {(isSuccess || isError) && (
        <HandleResponse
          isError={isError}
          isSuccess={isSuccess}
          error={error?.data?.msg || '发生异常'}
          message={data?.msg}
          onSuccess={onSuccess}
        />
      )}
      <ScrollView className="bg-white">
        <View className="flex justify-center items-center bg-white py-4">
          <Image
            source={
              avatar
                ? { uri: avatar, width: 160, height: 160 }
                : require('@/assets/images/friends.png')
            }
            style={{ width: 80, height: 80, borderRadius: 20 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            className="inline-block  mb-4"
          />
          <Text className="font-bold text-xl "> {displayName || '未知用户'} </Text>
        </View>
        {/* <ScrollView className="bg-[#F3F3F3] mx-10 h-40 rounded-xl p-3">
          <Text className="text-sm  ">你好，我是不素之霸，快加我好友</Text>
        </ScrollView> */}
        <View className="bg-[#F3F3F3] mx-10 h-40 rounded-xl p-3">
          <TextInput
            className="flex-grow p-1 text-left bg-transparent outline-none input focus:border-none"
            placeholder="添加备注"
            type="text"
            value={remark}
            onChangeText={remarkChange}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        <View className="bg-white h-2/6 px-10 pt-10">
          <LoginBtn
            onPress={() => submit()}
            className="mt-2 bg-[#1677FF] rounded-xl"
            textClassName="text-white"
          >
            添加好友
          </LoginBtn>
        </View>
      </ScrollView>
    </>
  )
}
