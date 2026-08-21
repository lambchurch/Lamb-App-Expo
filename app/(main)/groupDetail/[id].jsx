import { FlashList } from '@shopify/flash-list'
import { LinearGradient } from 'expo-linear-gradient'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import _ from 'lodash'
import { useState, useMemo } from 'react'
import {
  Image,
  TouchableOpacity,
  View,
  Text,
  ScrollView,
  TextInput,
  Dimensions,
} from 'react-native'

import { ShowWrapper } from '@/components'
import { useVerify } from '@/hooks'
import { useGetGroupDetailQuery } from '@/services'
import { screenOptionsHasTitleBack } from '@/utils'

export default function GroupDetail() {
  const router = useRouter()
  const [isShowRemark, setIsShowRemark] = useState(false)
  const [remark, setRemark] = useState('')
  const [isNotice, setIsNotice] = useState(true)
  const [videoList, setVideoList] = useState([{}, {}, {}, {}, {}, {}, {}, {}, {}, {}])
  const [memberList, setMemberList] = useState([{}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}])
  const { id: groupId } = useLocalSearchParams()
  const isVerify = useVerify()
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
  console.log('groupDetail', groupDetail)
  const memberLists = useMemo(() => {
    const data = _.cloneDeep(memberList)
    if (data.length - 1 >= 9) {
      return data.slice(0, 10)
    } else {
      data.push({})
      return data
    }
  }, [memberList])
  const groupDetailData = useMemo(() => {
    if (isSuccess && groupDetail) {
      return groupDetail.data.data
    }
    return {}
  }, [isSuccess, groupDetail])
  const remarkChange = () => {
    setIsShowRemark(!isShowRemark)
  }
  const { width: screenWidth } = Dimensions.get('window')
  // 计算每个盒子的尺寸（考虑间距）
  const ITEM_MARGIN = 4
  const ITEM_SIZE = (screenWidth - ITEM_MARGIN * 4) / 3 // (屏幕宽度 - 总间距) / 3
  const ITEM_MARGIN_SIX = 5
  const ITEM_SIZE_SIX = (screenWidth - ITEM_MARGIN_SIX * 4) / 6
  // name
  const submitHander = data => {
    // if (userInfo.displayName !== data.displayName) {
    //   editUser({
    //     body: {
    //       displayName: data.displayName,
    //       avatar: userInfo.avatar,
    //     },
    //   })
    // }
  }
  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '',
          headerRight: () => (
            <View className="">
              <TouchableOpacity
                onPress={() => {}}
                style={{ width: 30, height: 30, justifyContent: 'center', alignItems: 'center' }}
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
        <View className="flex justify-center items-center bg-white pb-3">
          <Image
            source={require('@/assets/images/friends.png')} // 静态资源路径
            style={{ width: 44, height: 44 }}
            className="inline-block  mb-1"
          />
          <View className="flex flex-row justify-center items-center space-x-2 mt-1">
            {!isShowRemark && (
              <Text className="text-lg font-bold text-xl ">
                {groupDetailData?.name ? groupDetailData?.name : '灯光组'}
              </Text>
            )}
            {isShowRemark && (
              <TextInput
                placeholder="请输入群聊名称"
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
                  submitHander({ name: remark })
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
        <View className=" bg-white my-2 py-2">
          <View className="flex-row items-stretch justify-between w-full px-4 mb-2">
            <Text className="text-base ">群成员（999）</Text>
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
              if (index === memberLists.length - 1) {
                return (
                  <TouchableOpacity
                    style={{
                      width: ITEM_SIZE_SIX,
                      height: ITEM_SIZE_SIX + 15,
                      margin: ITEM_MARGIN_SIX, // 每个边距的一半，实现均匀间距
                    }}
                    key={index}
                    onPress={() => {}}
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
                    <Text className="text-xs text-[#313131]">邀请好友</Text>
                  </TouchableOpacity>
                )
              }
              return (
                <TouchableOpacity
                  style={{
                    width: ITEM_SIZE_SIX,
                    height: ITEM_SIZE_SIX + 15,
                    margin: ITEM_MARGIN_SIX, // 每个边距的一半，实现均匀间距
                  }}
                  key={index}
                  onPress={() => {}}
                >
                  <View className="flex items-center justify-center">
                    <Image
                      style={{ width: ITEM_SIZE_SIX, height: ITEM_SIZE_SIX, marginBottom: 1 }}
                      source={require('@/assets/images/friends.png')}
                      className="rounded-xl"
                    />
                    <Text className="text-xs text-[#313131]">群成员</Text>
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
                <Text className="text-xs text-[#1677FF]">关闭通知</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
        <View className="bg-white my-2">
          <View className="flex-row items-stretch justify-between w-full px-4 mb-2 pt-2">
            <Text className="text-base font-medium">群公告</Text>
            <TouchableOpacity onPress={() => {}}>
              <Text className="text-sm font-medium text-[#1677FF]">编辑</Text>
            </TouchableOpacity>
          </View>

          <View className="h-24 text-[#4D4D4C] px-4">
            <Text>
              兄弟们确定了，炉石商店4款皮肤已进入倒计时，包括战士钻石皮肤“拉希奥合集”、圣骑士“神圣之火提里奥”、萨满“冰霜之王埃霍恩”以及猎人“燃烧邪焰哈卡”。
            </Text>
          </View>
        </View>
        <View className="flex-1 bg-white">
          <Text className="text-base font-medium py-2 pl-4">媒体库</Text>
          {/* <View className="flex-1">
            <FlashList
              data={videoList}
              renderItem={({ item, index }) => {
                return (
                  <TouchableOpacity
                    style={{
                      width: ITEM_SIZE,
                      height: ITEM_SIZE,
                      margin: ITEM_MARGIN / 2, // 每个边距的一半，实现均匀间距
                    }}
                    onPress={() => {}}
                  >
                    <View className="border-[1px] border-gray-300 flex-1 w-full h-full">
                      <Text>{index}</Text>
                    </View>
                  </TouchableOpacity>
                )
              }}
              numColumns={3} // 关键：设置每行显示3列
              estimatedItemSize={ITEM_SIZE}
              contentContainerStyle={{
                paddingHorizontal: ITEM_MARGIN / 2,
              }}
            />
          </View> */}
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
