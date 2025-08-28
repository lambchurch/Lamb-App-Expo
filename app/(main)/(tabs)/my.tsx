import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { Image, TouchableOpacity, View, Text, ScrollView, TextInput } from 'react-native'
import Toast from 'react-native-toast-message'

import bling from '@/assets/icons/bling.png'
import brush from '@/assets/icons/brush.png'
import exit from '@/assets/icons/exit.png'
import messagenotice from '@/assets/icons/messagenotice.png'
import opinion from '@/assets/icons/opinion.png'
import secriuty from '@/assets/icons/secriuty.png'
import { LoginBtn, ShowWrapper } from '@/components'
import { useAppDispatch } from '@/hooks'
import { userLogout } from '@/store'
import { screenOptionsHasTitle } from '@/utils'

export default function StartScreen() {
  const router = useRouter()
  const [isShowRemark, setIsShowRemark] = useState(false)
  const [remark, setRemark] = useState('')
  const [isNotice, setIsNotice] = useState(true)
  const dispatch = useAppDispatch()
  const menulist = [
    {
      icon: brush,
      text: '界面设置',
      bgColor: '#1677FF',
      onPress: () => {},
      top: 15,
    },
    {
      icon: messagenotice,
      text: '通知设置',
      bgColor: '#1677FF',
      onPress: () => {},
    },
    {
      icon: secriuty,
      text: '修改密码',
      bgColor: '#FF3141',
      onPress: () => {},
    },

    {
      icon: opinion,
      text: '意见反馈',
      bgColor: '#1677FF',
      onPress: () => {},
      top: 15,
    },
    {
      icon: bling,
      text: '版本1.0.0',
      bgColor: '#1677FF',
      onPress: () => {},
    },
    {
      icon: exit,
      text: '退出登陆',
      bgColor: '#FF3141',
      onPress: () => {
        dispatch(userLogout())
        router.replace('/login')
        Toast.show({
          type: 'success',
          text2: '已退出登录',
        })
      },
      top: 15,
    },
  ]
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '我的',
          headerTitle: () => null,
          headerLeft: () => (
            <TouchableOpacity
              className="ml-4"
              onPress={() => {
                // router.push('/my/setting')
              }}
            >
              <Image
                source={require('@/assets/icons/icon_app.png')}
                style={{ width: 24, height: 24 }}
              />
            </TouchableOpacity>
          ),
        }}
      />
      <ScrollView className="bg-[#fafbfc]">
        <View className="flex justify-center items-center bg-white pb-3">
          <Image
            source={require('@/assets/images/user.png')} // 静态资源路径
            style={{ width: 80, height: 80 }}
            className="inline-block  mb-1"
          />
          <View className="flex flex-row justify-center items-center space-x-2 mt-1">
            {!isShowRemark && (
              <Text className="text-lg font-bold text-xl ">{remark ? remark : '50组阿呆'}</Text>
            )}
            {isShowRemark && (
              <TextInput
                placeholder="请输入名称"
                value={remark} // 绑定状态值
                onChangeText={setRemark} // 设置值改变时的回调
                style={{
                  minWidth: 120,
                  fontSize: 18,
                  height: 40,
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
                  style={{ width: 19, height: 15, tintColor: '#0F1828' }}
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
                source={require('@/assets/icons/icon_like.png')}
              />
              <Text className="text-xs text-[#313131]">我的收藏</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => {}}>
            <View className="flex items-center space-x-2">
              <Image
                style={{ width: 24, height: 24, tintColor: '#000', marginBottom: 5 }}
                source={require('@/assets/icons/outline_message.png')}
              />
              <Text className="text-xs text-[#313131]">我的小组</Text>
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
                <Text className="text-xs text-[#1677FF]">关闭通知</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
        <View className="w-ful">
          {menulist.map((item, index) => {
            return (
              <TouchableOpacity
                className="flex flex-row px-4 items-center bg-white"
                onPress={() => item.onPress()}
                key={item.text}
                style={{
                  marginTop: item.top ? item.top : 0,
                }}
              >
                <View
                  className="rounded-xl my-2 items-center justify-center"
                  style={{ width: 36, height: 36, backgroundColor: item.bgColor }}
                >
                  <Image style={{ width: 24, height: 24 }} source={item.icon} />
                </View>

                <View className="flex-1 h-14 flex-row items-center ml-4 border-b border-[#000]/5">
                  <Text className="text-base">{item.text}</Text>
                </View>
              </TouchableOpacity>
            )
          })}
        </View>
      </ScrollView>
    </>
  )
}
