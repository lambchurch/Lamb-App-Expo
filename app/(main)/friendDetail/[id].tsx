import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import {
  TouchableOpacity,
  Pressable,
  View,
  Text,
  TextInput,
  Dimensions,
  ScrollView,
  Modal,
  useWindowDimensions,
} from 'react-native'

import { LoginBtn, ShowWrapper, RouterbackButton } from '@/components'
import Icons from '@/components/common/Icons'
import { useUserInfo, useVerify } from '@/hooks'
import { useGetFriendsListQuery } from '@/services'
import { screenOptionsHasTitleBack, plainHeaderItems } from '@/utils'

const DEFAULT_AVATAR = require('@/assets/images/friends.png')

export default function FriendDetail() {
  const router = useRouter()
  const { fontScale } = useWindowDimensions()
  const fontScaleCap = Math.min(fontScale, 1.6)
  const [isShowRemark, setIsShowRemark] = useState(false)
  const [remark, setRemark] = useState('')
  const [isNotice, setIsNotice] = useState(true)
  const [videoList, setVideoList] = useState([{}, {}, {}, {}, {}, {}, {}, {}, {}, {}])
  const [previewAvatar, setPreviewAvatar] = useState(false)
  const {
    id,
    displayName,
    avatar,
    remark: dec,
    returnGroupId,
    returnGroupName,
    returnGroupAvatar,
  } = useLocalSearchParams()
  const groupReturnId = String(
    Array.isArray(returnGroupId) ? returnGroupId[0] : returnGroupId || ''
  )
  const avatarUri = (Array.isArray(avatar) ? avatar[0] : avatar) || ''
  const { userInfo } = useUserInfo()
  const isVerify = useVerify()
  const { data: friendData } = useGetFriendsListQuery(undefined, { skip: !isVerify })
  const memberId = String(Array.isArray(id) ? id[0] : id || '')
  const selfId = String(userInfo?.userId ?? '')
  const isSelf = Boolean(memberId) && memberId === selfId
  const isFriend = useMemo(() => {
    const list = friendData?.data
    if (!Array.isArray(list) || !memberId) return false
    return list.some((friend: { contactee?: { id?: number }; contactor?: { id?: number } }) => {
      return (
        String(friend?.contactee?.id ?? '') === memberId ||
        String(friend?.contactor?.id ?? '') === memberId
      )
    })
  }, [friendData, memberId])
  const friendsReady = friendData !== undefined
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
      pathname: `/chats/friends/${memberId}`,
      params: {
        displayName,
        avatar,
        remark: dec,
      },
    })
  }
  const addFriend = () => {
    router.push({
      pathname: `/addFriendDetail/friendRequest/${memberId}`,
      params: {
        displayName,
        avatar,
        ...(groupReturnId
          ? {
              returnGroupId: groupReturnId,
              returnGroupName: Array.isArray(returnGroupName)
                ? returnGroupName[0]
                : returnGroupName,
              returnGroupAvatar: Array.isArray(returnGroupAvatar)
                ? returnGroupAvatar[0]
                : returnGroupAvatar,
            }
          : {}),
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
  const headerRightButtons = isFriend ? (
    <View className="flex flex-row items-center space-x-4">
      <Pressable onPress={() => {}} hitSlop={8}>
        <Image
          style={{ width: Math.round(24 * fontScaleCap), height: Math.round(24 * fontScaleCap) }}
          source={require('@/assets/icons/sc.png')}
        />
      </Pressable>
      <Pressable onPress={goToFriendSetting} hitSlop={8}>
        <Image
          style={{ width: Math.round(24 * fontScaleCap), height: Math.round(24 * fontScaleCap) }}
          source={require('@/assets/icons/setting.png')}
        />
      </Pressable>
    </View>
  ) : null

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '',
          headerRight: () => headerRightButtons,
          unstable_headerRightItems: () =>
            headerRightButtons ? plainHeaderItems(headerRightButtons) : [],
        }}
      />
      <Modal
        visible={previewAvatar}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPreviewAvatar(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}
          onPress={() => setPreviewAvatar(false)}
        >
          <Image
            source={avatarUri ? { uri: avatarUri } : DEFAULT_AVATAR}
            style={{ width: '100%', height: '100%' }}
            contentFit="contain"
            cachePolicy="memory-disk"
          />
        </Pressable>
      </Modal>
      <ScrollView className="bg-[#fafbfc]">
        <View className="flex justify-center items-center bg-white py-4">
          <Pressable onPress={() => setPreviewAvatar(true)}>
            <Image
              source={avatarUri ? { uri: avatarUri, width: 160, height: 160 } : DEFAULT_AVATAR}
              style={{ width: 80, height: 80, borderRadius: 20 }}
              contentFit="cover"
              cachePolicy="memory-disk"
              className="inline-block  mb-4"
            />
          </Pressable>
          <Text className="font-bold text-xl ">{displayName}</Text>
          {isFriend ? (
            <View className="flex flex-row justify-center items-center space-x-2 mt-1">
              {!isShowRemark && (
                <Text className="text-xs text-[#6f747e] ">{remark ? remark : '备注名字'}</Text>
              )}
              {isShowRemark && (
                <TextInput
                  placeholder="请输入备注姓名"
                  value={remark}
                  onChangeText={setRemark}
                  allowFontScaling={false}
                  style={{
                    minWidth: 120,
                    fontSize: Math.round(16 * fontScaleCap),
                    lineHeight: Math.round(22 * fontScaleCap),
                    height: Math.round(32 * fontScaleCap),
                    textAlign: 'center',
                    color: '#6f747e',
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
                    style={{
                      width: Math.round(15 * fontScaleCap),
                      height: Math.round(12 * fontScaleCap),
                      tintColor: '#6f747e',
                    }}
                    source={require('@/assets/icons/user-edit.png')}
                  />
                </TouchableOpacity>
              )}
            </View>
          ) : null}
        </View>
        {isFriend ? (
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
            <TouchableOpacity
              onPress={() => {
                router.push({
                  pathname: `/friendSearch/${memberId}`,
                  params: {
                    displayName: String(
                      Array.isArray(displayName) ? displayName[0] : displayName || '好友'
                    ),
                    avatar: avatarUri,
                  },
                })
              }}
            >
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
        ) : null}
        {/* <View className=" bg-white">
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
        </View> */}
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
      {friendsReady && !isSelf ? (
        <View className="px-5 absolute bottom-10 w-full">
          <LoginBtn
            onPress={isFriend ? startChart : addFriend}
            className="mt-5 bg-[#1677FF] rounded-xl"
            textClassName="text-white"
          >
            {isFriend ? '开始聊天' : '添加好友'}
          </LoginBtn>
        </View>
      ) : null}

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
