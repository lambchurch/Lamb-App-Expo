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

import { LoginBtn, ShowWrapper, RouterbackButton } from '@/components'
import Icons from '@/components/common/Icons'
import { screenOptionsHasTitleBack } from '@/utils'

export default function FriendDetail() {
  const router = useRouter()
  const [isShowRemark, setIsShowRemark] = useState(false)
  const [remark, setRemark] = useState('')
  const [isNotice, setIsNotice] = useState(true)
  const [videoList, setVideoList] = useState([{}, {}, {}, {}, {}, {}, {}, {}, {}, {}])
  const { id, displayName, avatar, remark: dec } = useLocalSearchParams()
  console.log('id', id)
  const remarkChange = () => {
    setIsShowRemark(!isShowRemark)
  }
  const { width: screenWidth } = Dimensions.get('window')
  // 计算每个盒子的尺寸（考虑间距）
  const ITEM_MARGIN = 4
  const ITEM_SIZE = (screenWidth - ITEM_MARGIN * 4) / 3 // (屏幕宽度 - 总间距) / 3
  const startChart = () => {
    router.push({
      pathname: `/chats/friends/${id}`,
      params: {
        displayName,
        avatar,
        remark: dec,
      },
    })
  }
  const goToFriendSetting = () => {
    router.push({
      pathname: `/friendDetail/friendSettings/${id}`,
      params: {
        displayName,
        avatar,
        remark: dec,
      },
    })
  }
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '',
          headerRight: () => (
            <View className="flex flex-row items-center space-x-4">
              <TouchableOpacity onPress={() => {}}>
                <Image
                  className=""
                  style={{ width: 24, height: 24 }}
                  source={require('@/assets/icons/sc.png')}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  goToFriendSetting()
                }}
              >
                <Image
                  className=""
                  style={{ width: 24, height: 24 }}
                  source={require('@/assets/icons/setting.png')}
                />
              </TouchableOpacity>
            </View>
          ),
        }}
      />
      <ScrollView className="bg-[#fafbfc]">
        <View className="flex justify-center items-center bg-white py-4">
          <Image
            source={
              avatar
                ? {
                    uri: avatar,
                  }
                : require('@/assets/images/user.png')
            }
            style={{ width: 80, height: 80, borderRadius: 20 }}
            className="inline-block  mb-4"
          />
          <Text className="font-bold text-xl ">{displayName}</Text>
          <View className="flex flex-row justify-center items-center space-x-2 mt-1">
            {!isShowRemark && (
              <Text className="text-xs text-[#6f747e] ">{remark ? remark : '备注名字'}</Text>
            )}
            {isShowRemark && (
              <TextInput
                placeholder="请输入备注姓名"
                value={remark} // 绑定状态值
                onChangeText={setRemark} // 设置值改变时的回调
                style={{
                  minWidth: 120,
                  fontSize: 12,
                  height: 20,
                }}
                onSubmitEditing={() => {
                  // 用户按下回车键时的处理
                  setIsShowRemark(false) // 可以隐藏输入框
                }}
                autoFocus // 自动获取焦点
                onBlur={() => setIsShowRemark(false)} // 失去焦点时隐藏
              />
            )}
            {!isShowRemark && (
              <TouchableOpacity onPress={() => setIsShowRemark(true)}>
                <Image
                  style={{ width: 15, height: 12, tintColor: '#6f747e' }}
                  source={require('@/assets/icons/user-edit.png')}
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
        <View className="flex-row items-center justify-around bg-white my-2 py-2">
          <TouchableOpacity onPress={() => {}}>
            <View className="flex items-center">
              <Image
                style={{ width: 24, height: 24, tintColor: '#000', marginBottom: 5 }}
                source={require('@/assets/icons/outline_phone.png')}
              />
              <Text className="text-xs text-[#313131]">语音通话</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => {}}>
            <View className="flex items-center space-x-2">
              <Image
                style={{ width: 24, height: 24, tintColor: '#000', marginBottom: 5 }}
                source={require('@/assets/icons/outline_message.png')}
              />
              <Text className="text-xs text-[#313131]">聊天记录</Text>
            </View>
          </TouchableOpacity>

          {isNotice && (
            <TouchableOpacity onPress={() => setIsNotice(false)}>
              <View className="flex items-center space-x-2">
                <Image
                  style={{ width: 24, height: 24, tintColor: '#FF3141', marginBottom: 5 }}
                  source={require('@/assets/icons/bell_close.png')}
                />
                <Text className="text-xs text-[#FF3141]">关闭通知</Text>
              </View>
            </TouchableOpacity>
          )}
          {!isNotice && (
            <TouchableOpacity onPress={() => setIsNotice(true)}>
              <View className="flex items-center space-x-2">
                <Image
                  style={{ width: 24, height: 24, tintColor: '#1677FF', marginBottom: 5 }}
                  source={require('@/assets/icons/bell_open.png')}
                />
                <Text className="text-xs text-[#1677FF]">开启通知</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
        <View className=" bg-white">
          <Text className="text-base font-medium py-2 pl-4">聊天媒体库</Text>
          <View className="flex-1 flex-row flex-wrap">
            {videoList.map((item, index) => {
              return (
                <TouchableOpacity
                  style={{
                    width: ITEM_SIZE,
                    height: ITEM_SIZE,
                    margin: ITEM_MARGIN / 2, // 每个边距的一半，实现均匀间距
                  }}
                  key={index}
                  onPress={() => {}}
                >
                  <View className="border-[1px] border-gray-300 flex-1 w-full h-full">
                    <Text>视频{index}</Text>
                  </View>
                </TouchableOpacity>
              )
            })}
          </View>
        </View>
      </ScrollView>
      <LinearGradient
        colors={['rgba(255,255,255,0)', 'rgba(255,255,255,1)']}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 100,
        }}
      />
      <View className="px-5 absolute bottom-10 w-full">
        <LoginBtn
          onPress={() => {
            startChart()
          }}
          className="mt-5 bg-[#1677FF] rounded-xl"
          textClassName="text-white"
        >
          开始聊天
        </LoginBtn>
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
