import { FlashList } from '@shopify/flash-list'
import * as Clipboard from 'expo-clipboard'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  TouchableOpacity,
  Pressable,
  View,
  Text,
  ScrollView,
  TextInput,
  Dimensions,
  Platform,
  Modal,
  useWindowDimensions,
} from 'react-native'
import Toast from 'react-native-toast-message'

import { HandleResponse, ShowWrapper } from '@/components'
import { useUserInfo, useVerify } from '@/hooks'
import { useGetGroupDetailQuery, useUpdateGroupDetailMutation } from '@/services'
import { screenOptionsHasTitleBack, plainHeaderItems } from '@/utils'

export default function GroupDetail() {
  const router = useRouter()
  const { fontScale } = useWindowDimensions()
  const fontScaleCap = Math.min(fontScale, 1.6)
  const noticeFontSize = Math.round(16 * fontScaleCap)
  const [isShowRemark, setIsShowRemark] = useState(false)
  const [remark, setRemark] = useState('')
  const [isShowNoticeEdit, setIsShowNoticeEdit] = useState(false)
  const [notice, setNotice] = useState('')
  const [selectingNotice, setSelectingNotice] = useState(false)
  const [noticeSelection, setNoticeSelection] = useState()
  const selectedNoticeRef = useRef('')
  const noticeInputRef = useRef(null)
  const editingNameRef = useRef(false)
  const editingNoticeRef = useRef(false)
  const [isNotice, setIsNotice] = useState(true)
  const [previewAvatar, setPreviewAvatar] = useState(false)
  const [videoList, setVideoList] = useState([{}, {}, {}, {}, {}, {}, {}, {}, {}, {}])
  const { id: groupId } = useLocalSearchParams()
  const isVerify = useVerify()
  const { userInfo } = useUserInfo()
  const {
    data: groupDetail,
    isLoading,
    error,
    refetch,
    isFetching,
    isError,
    isSuccess,
  } = useGetGroupDetailQuery(
    { groupId },
    {
      skip: !isVerify, //没有验证则不发送请求
    }
  )

  const [
    updateGroupDetail,
    { data: updateData, isSuccess: isUpdateSuccess, isError: isUpdateError, error: updateError },
  ] = useUpdateGroupDetailMutation()
  const groupDetailData = useMemo(() => {
    if (isSuccess && groupDetail) {
      return groupDetail.data
    }
    return {}
  }, [isSuccess, groupDetail])
  const isManager = useMemo(() => {
    const myId = userInfo?.userId
    if (!myId) return false
    const managers = Array.isArray(groupDetailData?.managers) ? groupDetailData.managers : []
    console.log('managers', managers)
    return managers.some(item => {
      const user = item
      return String(user?.id ?? item?.id) === String(myId)
    })
  }, [groupDetailData, userInfo])
  const { width: screenWidth } = Dimensions.get('window')
  // 计算每个盒子的尺寸（考虑间距）
  const ITEM_MARGIN = 4
  const ITEM_SIZE = (screenWidth - ITEM_MARGIN * 4) / 3 // (屏幕宽度 - 总间距) / 3
  const ITEM_MARGIN_SIX = 5
  const memberLabelSize = Math.round(12 * fontScaleCap)
  const memberLabelHeight = Math.round(16 * fontScaleCap)
  const memberContentWidth = screenWidth - 24
  const memberMinItem = memberLabelSize * 4 + 4
  let memberColumns = 6
  while (
    memberColumns > 3 &&
    memberContentWidth / memberColumns - ITEM_MARGIN_SIX * 2 < memberMinItem
  ) {
    memberColumns -= 1
  }
  const ITEM_SIZE_SIX = memberContentWidth / memberColumns - ITEM_MARGIN_SIX * 2
  const memberLists = useMemo(() => {
    const participants = Array.isArray(groupDetailData?.participants)
      ? groupDetailData.participants
      : []
    const shown = participants.slice(0, memberColumns * 2 - 1)
    return [...shown, { isInvite: true }]
  }, [groupDetailData, memberColumns])
  const startEditName = () => {
    setRemark(groupDetailData?.name || '')
    editingNameRef.current = true
    setIsShowRemark(true)
  }
  const submitGroupDetail = fields => {
    const formData = new FormData()
    Object.entries(fields).forEach(([key, value]) => {
      if (value === undefined || value === null) return
      formData.append(key, String(value))
    })
    return updateGroupDetail({ body: formData })
  }
  const saveGroupName = () => {
    if (!editingNameRef.current) return
    editingNameRef.current = false
    setIsShowRemark(false)
    const name = remark.trim()
    // 不传或空字符串表示不修改群名
    if (!name || name === (groupDetailData?.name || '')) return
    submitGroupDetail({
      id: String(groupId),
      name,
    })
  }
  const startEditNotice = () => {
    setSelectingNotice(false)
    setNotice(groupDetailData?.notices || '')
    editingNoticeRef.current = true
    setIsShowNoticeEdit(true)
  }
  const saveGroupNotice = () => {
    if (!editingNoticeRef.current) return
    editingNoticeRef.current = false
    setIsShowNoticeEdit(false)
    const notices = notice.trim()
    // 空字符串表示清空群公告
    if (notices === (groupDetailData?.notices || '')) return
    submitGroupDetail({
      id: String(groupId),
      notices,
    })
  }
  const noticeText = groupDetailData?.notices ? String(groupDetailData.notices) : ''

  useEffect(() => {
    if (!selectingNotice) {
      setNoticeSelection(undefined)
      return
    }
    setNoticeSelection({ start: 0, end: noticeText.length })
    selectedNoticeRef.current = noticeText
    const focusTimer = setTimeout(() => noticeInputRef.current?.focus(), 40)
    const releaseTimer = setTimeout(() => setNoticeSelection(undefined), 400)
    return () => {
      clearTimeout(focusTimer)
      clearTimeout(releaseTimer)
    }
  }, [selectingNotice, noticeText])

  const copySelectedNotice = async () => {
    const text = selectedNoticeRef.current || noticeText
    if (!text) return
    try {
      await Clipboard.setStringAsync(text)
      Toast.show({ type: 'success', text2: '已复制' })
    } catch {
      Toast.show({ type: 'error', text2: '复制失败' })
    }
    setSelectingNotice(false)
  }

  const settingButton = (
    <Pressable
      onPress={() => {
        router.push({
          pathname: '/groupDetail/groupSettings/' + groupId,
          params: {
            displayName: groupDetailData?.name,
            avatar: groupDetailData?.avatar,
          },
        })
      }}
      hitSlop={12}
      style={{
        width: Math.round(30 * fontScaleCap),
        height: Math.round(30 * fontScaleCap),
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Image
        style={{ width: Math.round(24 * fontScaleCap), height: Math.round(24 * fontScaleCap) }}
        source={require('@/assets/icons/setting.png')}
      />
    </Pressable>
  )

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '',
          headerRight: () => settingButton,
          unstable_headerRightItems: () => plainHeaderItems(settingButton),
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
            source={
              groupDetailData?.avatar
                ? { uri: groupDetailData.avatar }
                : require('@/assets/images/friends.png')
            }
            style={{ width: '100%', height: '100%' }}
            contentFit="contain"
            cachePolicy="memory-disk"
          />
        </Pressable>
      </Modal>
      <View className="flex-1">
        {selectingNotice ? (
          <Pressable
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
            onPress={() => setSelectingNotice(false)}
          />
        ) : null}
        <ScrollView
          className="bg-[#fafbfc]"
          scrollEnabled={!selectingNotice}
          pointerEvents={selectingNotice ? 'box-none' : 'auto'}
        >
        <View className="flex justify-center items-center bg-white pb-3">
          <Pressable onPress={() => setPreviewAvatar(true)}>
            <Image
              source={
                groupDetailData?.avatar
                  ? { uri: groupDetailData.avatar, width: 160, height: 160 }
                  : require('@/assets/images/friends.png')
              }
              style={{
                width: Math.round(64 * fontScaleCap),
                height: Math.round(64 * fontScaleCap),
                borderRadius: Math.round(16 * fontScaleCap),
              }}
              contentFit="cover"
              cachePolicy="memory-disk"
              className="inline-block mb-1"
            />
          </Pressable>
          <View className="flex flex-row justify-center items-center space-x-2 mt-1">
            {(!isManager || !isShowRemark) && (
              <Text className="text-lg font-bold text-xl ">
                {groupDetailData?.name ? groupDetailData?.name : '灯光组'}
              </Text>
            )}
            {isManager && isShowRemark && (
              <TextInput
                placeholder="请输入群聊名称"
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
                onSubmitEditing={saveGroupName}
                autoFocus
                onBlur={saveGroupName}
              />
            )}
            {isManager && !isShowRemark && (
              <TouchableOpacity onPress={startEditName}>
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
        <View className=" bg-white my-2 py-2">
          <View className="flex-row items-stretch justify-between w-full px-4 mb-2">
            <Text className="text-base ">群成员（{groupDetailData?.participants?.length}）</Text>
            <TouchableOpacity
              onPress={() => {
                router.push('/groupDetail/groupAllFriends/' + groupId)
              }}
            >
              <Text className="text-sm font-medium text-[#1677FF]">查看全部</Text>
            </TouchableOpacity>
          </View>
          <View className="flex-row items-center  w-full flex-wrap px-3">
            {memberLists.map((item, index) => {
              if (item.isInvite) {
                return (
                  <TouchableOpacity
                    style={{
                      width: ITEM_SIZE_SIX,
                      height: ITEM_SIZE_SIX + memberLabelHeight + 4,
                      margin: ITEM_MARGIN_SIX,
                    }}
                    key="invite"
                    onPress={() => {
                      router.push({
                        pathname: '/createGroup',
                        params: { groupId: String(groupId) },
                      })
                    }}
                  >
                    <View
                      className="flex items-center justify-center bg-[#F5F5F5] rounded-xl"
                      style={{ width: ITEM_SIZE_SIX, height: ITEM_SIZE_SIX }}
                    >
                      <Image
                        style={{ width: 14, height: 14, marginBottom: 1 }}
                        source={require('@/assets/icons/add.png')}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      allowFontScaling={false}
                      style={{
                        width: '100%',
                        fontSize: memberLabelSize,
                        lineHeight: memberLabelHeight,
                        textAlign: 'center',
                        color: '#313131',
                      }}
                    >
                      邀请好友
                    </Text>
                  </TouchableOpacity>
                )
              }
              const member = item?.contactee || item?.user || item
              const memberName = member?.displayName || member?.nickname || '群成员'
              const memberAvatar = member?.avatar
              return (
                <TouchableOpacity
                  style={{
                    width: ITEM_SIZE_SIX,
                    height: ITEM_SIZE_SIX + memberLabelHeight + 4,
                    margin: ITEM_MARGIN_SIX,
                  }}
                  key={member?.id ?? index}
                  onPress={() => {}}
                >
                  <View className="flex items-center justify-center">
                    <Image
                      style={{ width: ITEM_SIZE_SIX, height: ITEM_SIZE_SIX, marginBottom: 1 }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      source={
                        memberAvatar
                          ? { uri: memberAvatar, width: 120, height: 120 }
                          : require('@/assets/images/friends.png')
                      }
                      className="rounded-xl"
                    />
                    <Text
                      numberOfLines={1}
                      allowFontScaling={false}
                      style={{
                        width: '100%',
                        fontSize: memberLabelSize,
                        lineHeight: memberLabelHeight,
                        textAlign: 'center',
                        color: '#313131',
                      }}
                    >
                      {memberName}
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            })}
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
          <TouchableOpacity
            onPress={() => {
              router.push({
                pathname: `/groupSearch/${groupId}`,
                params: {
                  name: groupDetailData?.name || '群聊',
                  avatar: groupDetailData?.avatar || '',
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
                <Text className="text-xs text-[#1677FF]">关闭通知</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
        <View className="bg-white my-2">
          <View className="flex-row items-stretch justify-between w-full px-4 mb-2 pt-2">
            <Text className="text-base font-medium">群公告</Text>
            <View className="flex-row items-center">
              {selectingNotice ? (
                <TouchableOpacity onPress={copySelectedNotice} className="mr-4">
                  <Text className="text-sm font-medium text-[#1677FF]">复制</Text>
                </TouchableOpacity>
              ) : null}
              {isManager && (
                <TouchableOpacity onPress={isShowNoticeEdit ? saveGroupNotice : startEditNotice}>
                  <Text className="text-sm font-medium text-[#1677FF]">
                    {isShowNoticeEdit ? '完成' : '编辑'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View className="px-4 pb-3" style={{ minHeight: 96 }}>
            {isManager && isShowNoticeEdit ? (
              <TextInput
                placeholder="请输入群公告"
                value={notice}
                onChangeText={setNotice}
                multiline
                textAlignVertical="top"
                autoFocus
                allowFontScaling={false}
                style={{ fontSize: noticeFontSize, lineHeight: Math.round(24 * fontScaleCap), color: '#4D4D4C', minHeight: 88 }}
              />
            ) : selectingNotice ? (
              <TextInput
                ref={noticeInputRef}
                value={noticeText}
                multiline
                scrollEnabled={false}
                showSoftInputOnFocus={false}
                selectTextOnFocus
                contextMenuHidden={Platform.OS === 'ios'}
                underlineColorAndroid="transparent"
                textAlignVertical="top"
                allowFontScaling={false}
                {...(noticeSelection ? { selection: noticeSelection } : {})}
                selectionColor="rgba(22,119,255,0.35)"
                onSelectionChange={event => {
                  const { start, end } = event.nativeEvent.selection
                  selectedNoticeRef.current =
                    start < end ? noticeText.slice(start, end) : noticeText
                }}
                style={{
                  fontSize: noticeFontSize,
                  lineHeight: Math.round(24 * fontScaleCap),
                  color: '#4D4D4C',
                  padding: 0,
                  margin: 0,
                }}
              />
            ) : (
              <Pressable
                delayLongPress={350}
                disabled={!noticeText}
                onLongPress={() => setSelectingNotice(true)}
              >
                <Text className="text-base leading-6 text-[#4D4D4C]">{noticeText || '暂无公告'}</Text>
              </Pressable>
            )}
          </View>
        </View>
        {/* <View className="flex-1 bg-white">
          <Text className="text-base font-medium py-2 pl-4">媒体库</Text>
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
      </View>

      {(isUpdateSuccess || isUpdateError) && (
        <HandleResponse
          isError={isUpdateError}
          isSuccess={isUpdateSuccess}
          error={updateError?.data?.msg || '修改失败'}
          message="修改成功"
        />
      )}
      <ShowWrapper
        error={error}
        isError={isError}
        refetch={refetch}
        isFetching={isFetching}
        isSuccess={isSuccess}
        type="detail"
      />
    </>
  )
}
