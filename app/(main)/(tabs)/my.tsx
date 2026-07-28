import { yupResolver } from '@hookform/resolvers/yup'
import * as ImagePicker from 'expo-image-picker'
import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { SubmitHandler, useForm } from 'react-hook-form'
import {
  Image,
  TouchableOpacity,
  View,
  Text,
  ScrollView,
  TextInput,
  Modal,
  Alert,
} from 'react-native'
import Toast from 'react-native-toast-message'

import bling from '@/assets/icons/bling.png'
import brush from '@/assets/icons/brush.png'
import exit from '@/assets/icons/exit.png'
import messagenotice from '@/assets/icons/messagenotice.png'
import opinion from '@/assets/icons/opinion.png'
import secriuty from '@/assets/icons/secriuty.png'
import { HandleResponse, LoginBtn, ShowWrapper, TextField } from '@/components'
import { useAppDispatch, useUserInfo } from '@/hooks'
import { useEditUserMutation } from '@/services'
import { useUploadAvatarMutation, useUploadFileMutation } from '@/services/file.service'
import { userLogout } from '@/store'
import { screenOptionsHasTitle } from '@/utils'
export default function StartScreen() {
  const router = useRouter()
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
  const [editUser, { data, isSuccess, isLoading, error, isError }] = useEditUserMutation()
  const [
    uploadImage,
    {
      data: imageData,
      isSuccess: imageISsuccess,
      isLoading: imageIsLoading,
      error: imageError,
      isError: imageIsError,
    },
  ] = useUploadAvatarMutation()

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
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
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
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5, // 0~1，降低质量减小文件体积
      })
    }
    if (!result.canceled && result.assets && result.assets.length > 0) {
      const imageUri = result.assets[0].uri
      const mimeType = result.assets[0].mimeType
      const fileName = result.assets[0].fileName || `avatar_${Date.now()}.jpg`
      console.log('result22', result.assets[0])
      // TODO: 调用上传接口更新头像
      const formData = new FormData()
      formData.append('file', {
        uri: imageUri, // 文件的URI路径
        name: fileName, // 文件名
        type: mimeType, // 文件类型
      })
      const uploadResult = await uploadImage({
        body: formData,
      })
      console.log('uploadResult', uploadResult)
      if (uploadResult.data && uploadResult.data.code === 20000) {
        const fileUrl = uploadResult.data.data

        // TODO: 更新用户头像到服务器
        await editUser({
          body: { avatar: fileUrl.url, displayName: remark || userInfo.displayName },
        })
        setShowAvatarModal(false)
      }
    }
  }
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '我的',
          headerTitle: () => null,
          headerRight: () => (
            <TouchableOpacity
              className="mr-4"
              onPress={() => {
                router.push('/qrPage')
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
          <TouchableOpacity onPress={() => setShowAvatarModal(true)} activeOpacity={0.7}>
            <Image
              source={
                userInfo?.avatar
                  ? {
                      uri: userInfo.avatar,
                    }
                  : require('@/assets/images/user.png')
              }
              style={{ width: 80, height: 80, borderRadius: 20 }}
              className="inline-block  mb-1"
            />
          </TouchableOpacity>
          <View className="flex flex-row justify-center items-center space-x-2 mt-1">
            {!isShowRemark && (
              <Text className="text-lg font-bold text-xl ">
                {userInfo?.displayName ? userInfo?.displayName : '小羊2'}
              </Text>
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
                  submitHander({ displayName: remark })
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
