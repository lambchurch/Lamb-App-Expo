import { yupResolver } from '@hookform/resolvers/yup'
import Constants from 'expo-constants'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { SubmitHandler, useForm } from 'react-hook-form'
import {
  TouchableOpacity,
  Pressable,
  View,
  Text,
  ScrollView,
  TextInput,
  Modal,
  Alert,
  useWindowDimensions,
} from 'react-native'
import Toast from 'react-native-toast-message'

import bling from '@/assets/icons/bling.png'
import brush from '@/assets/icons/brush.png'
import exit from '@/assets/icons/exit.png'
import messagenotice from '@/assets/icons/messagenotice.png'
import opinion from '@/assets/icons/opinion.png'
import secriuty from '@/assets/icons/secriuty.png'
import { HandleResponse, LoginBtn, ShowWrapper, TextField } from '@/components'
import { useAppDispatch, useAppSelector, useUserInfo } from '@/hooks'
import { useEditUserMutation } from '@/services'
import { uploadAvatarWithXHR } from '@/services/file.service'
import { userLogout } from '@/store'
import { screenOptionsHasTitle, plainHeaderItems } from '@/utils'

const appVersion = Constants.nativeAppVersion || Constants.expoConfig?.version || '1.0.1'
const buildNumber = Constants.nativeBuildVersion
const versionLabel =
  buildNumber && !String(appVersion).includes(`(${buildNumber})`)
    ? `版本${appVersion} (${buildNumber})`
    : `版本${appVersion}`

export default function StartScreen() {
  const router = useRouter()
  const { fontScale } = useWindowDimensions()
  const fontScaleCap = Math.min(fontScale, 1.6)
  const { userInfo, isVerify, isLoading: userloading } = useUserInfo()
  const [isShowRemark, setIsShowRemark] = useState(false)
  const [remark, setRemark] = useState(userInfo?.displayName)
  const [isNotice, setIsNotice] = useState(true)
  const [showAvatarModal, setShowAvatarModal] = useState(false)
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
      onPress: () => router.push('/modifyPassword'),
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
      text: versionLabel,
      bgColor: '#1677FF',
      onPress: () => {},
    },
    {
      icon: exit,
      text: '退出登陆',
      bgColor: '#FF3141',
      onPress: async () => {
        await dispatch(userLogout({ unbindDevice: true }))
        router.replace('/login')
        Toast.show({
          type: 'success',
          text2: '已退出登录',
        })
      },
      top: 15,
    },
  ]
  const [editUser, { data, isSuccess, isLoading, error, isError }] = useEditUserMutation()
  const token = useAppSelector((state: any) => state.user.token)

  const submitHander = data => {
    if (userInfo.displayName !== data.displayName) {
      editUser({
        body: {
          displayName: data.displayName,
          avatar: userInfo.avatar,
        },
      })
    }
  }
  const handleAvatarChange = async type => {
    let result

    if (type === 'camera') {
      // 拍照功能
      const cameraPermission = await ImagePicker.requestCameraPermissionsAsync()

      if (cameraPermission.granted === false) {
        Alert.alert('需要相机权限才能拍照')
        return
      }

      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5, // 0~1，降低质量减小文件体积
      })
    } else if (type === 'album') {
      // 从相册选择
      const albumPermission = await ImagePicker.requestMediaLibraryPermissionsAsync()

      if (albumPermission.granted === false) {
        Alert.alert('需要相册权限才能选择图片')
        return
      }

      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5, // 0~1，降低质量减小文件体积
      })
    }
    if (!result.canceled && result.assets && result.assets.length > 0) {
      const imageUri = result.assets[0].uri
      const mimeType = result.assets[0].mimeType || 'image/jpeg'
      const fileName = result.assets[0].fileName || `avatar_${Date.now()}.jpg`
      try {
        const uploadResult = await uploadAvatarWithXHR({
          file: { uri: imageUri, name: fileName, type: mimeType },
          token,
        })
        const fileUrl = uploadResult.data
        await editUser({
          body: { avatar: fileUrl.url, displayName: remark || userInfo.displayName },
        })
        setShowAvatarModal(false)
      } catch (err) {
        __DEV__ && console.warn('[avatar] 上传失败:', err)
        Alert.alert('提示', err?.msg || err?.message || '头像上传失败')
      }
    }
  }
  const qrButton = (
    <Pressable className="mr-4" onPress={() => router.push('/qrPage')} hitSlop={12}>
      <Image source={require('@/assets/icons/icon_app.png')} style={{ width: 24, height: 24 }} />
    </Pressable>
  )
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '我的',
          headerTitle: () => null,
          headerRight: () => qrButton,
          unstable_headerRightItems: () => plainHeaderItems(qrButton),
        }}
      />
      <ScrollView className="bg-[#fafbfc]">
        <View className="flex justify-center items-center bg-white pb-3">
          <TouchableOpacity onPress={() => setShowAvatarModal(true)} activeOpacity={0.7}>
            <Image
              source={
                userInfo?.avatar
                  ? { uri: userInfo.avatar, width: 160, height: 160 }
                  : require('@/assets/images/friends.png')
              }
              style={{ width: 80, height: 80, borderRadius: 20 }}
              contentFit="cover"
              cachePolicy="memory-disk"
              className="inline-block  mb-1"
            />
          </TouchableOpacity>
          <View className="flex flex-row justify-center items-center space-x-2 mt-1">
            {!isShowRemark && (
              <Text className="text-lg font-bold text-xl ">
                {userInfo?.displayName ? userInfo?.displayName : '小羊'}
              </Text>
            )}
            {isShowRemark && (
              <TextInput
                placeholder="请输入名称"
                value={remark}
                onChangeText={setRemark}
                allowFontScaling={false}
                style={{
                  minWidth: 120,
                  fontSize: Math.round(20 * fontScaleCap),
                  lineHeight: Math.round(28 * fontScaleCap),
                  height: Math.round(40 * fontScaleCap),
                  fontWeight: '700',
                  textAlign: 'center',
                  color: '#111',
                }}
                onSubmitEditing={() => {
                  // 用户按下回车键时的处理
                  setIsShowRemark(false) // 可以隐藏输入框
                  submitHander({ displayName: remark })
                }}
                autoFocus // 自动获取焦点
                onBlur={() => setIsShowRemark(false)} // 失去焦点时隐藏
              />
            )}
            {!isShowRemark && (
              <TouchableOpacity onPress={() => setIsShowRemark(true)}>
                <Image
                  style={{
                    width: Math.round(19 * fontScaleCap),
                    height: Math.round(15 * fontScaleCap),
                    tintColor: '#0F1828',
                  }}
                  source={require('@/assets/icons/user-edit.png')}
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
        <Modal
          visible={showAvatarModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowAvatarModal(false)}
          style={{ margin: 0, justifyContent: 'flex-end' }}
        >
          <View className="flex-1 justify-end bg-black/50">
            <TouchableOpacity
              className="flex-1 justify-end"
              activeOpacity={1}
              onPress={() => setShowAvatarModal(false)}
            >
              <View className="flex-1 justify-end">
                <View
                  className="bg-white rounded-t-3xl px-6 pb-8"
                  onStartShouldSetResponder={() => true}
                >
                  <View className="items-center py-4 border-b border-gray-200">
                    <Text className="text-lg font-semibold">修改头像</Text>
                  </View>

                  <TouchableOpacity
                    className="flex-row items-center py-4 border-b border-gray-100"
                    onPress={() => handleAvatarChange('camera')}
                  >
                    <Text className="text-base">拍照</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    className="flex-row items-center py-4 border-b border-gray-100"
                    onPress={() => handleAvatarChange('album')}
                  >
                    <Text className="text-base">从相册选择</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    className="flex-row items-center py-4 mt-2"
                    onPress={() => setShowAvatarModal(false)}
                  >
                    <Text className="text-base text-center w-full text-[#FF3141]">取消</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </Modal>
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
          {/* <TouchableOpacity onPress={() => {}}>
            <View className="flex items-center space-x-2">
              <Image
                style={{ width: 24, height: 24, tintColor: '#000', marginBottom: 5 }}
                source={require('@/assets/icons/outline_message.png')}
              />
              <Text className="text-xs text-[#313131]">我的小组</Text>
            </View>
          </TouchableOpacity> */}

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
