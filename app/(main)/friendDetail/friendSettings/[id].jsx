import { Image } from 'expo-image'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo } from 'react'
import { TouchableOpacity, View, Text, ScrollView, Switch, Alert } from 'react-native'

import ClearChatHistoryButton from '@/components/chat/ClearChatHistoryButton'
import Icons from '@/components/common/Icons'
import { useAppDispatch, useAppSelector, useUserInfo } from '@/hooks'
import { useBlockFriendMutation } from '@/services'
import {
  getChatKey,
  loadConversationPreviews,
  setConversationPin,
} from '@/store/slices/messages.slice'
import { screenOptionsHasTitleBack } from '@/utils'

export default function FriendSettings() {
  const router = useRouter()
  const dispatch = useAppDispatch()
  const { id, displayName, avatar } = useLocalSearchParams()
  const { userInfo } = useUserInfo()
  const currentUserId = userInfo?.userId ?? 0
  const peerId = Number(id)
  const [blockFriends, { data, isSuccess, isError, isLoading, error }] = useBlockFriendMutation()
  const chatKey = useMemo(
    () => (currentUserId && peerId ? getChatKey('member', peerId, currentUserId) : ''),
    [currentUserId, peerId]
  )
  const isPinned = useAppSelector(state =>
    Boolean(state.messages?.conversationPreviews?.find(item => item.chatKey === chatKey)?.pinned)
  )

  useEffect(() => {
    dispatch(loadConversationPreviews())
  }, [dispatch])

  const handleTogglePin = value => {
    if (!chatKey) return
    dispatch(
      setConversationPin({
        chatKey,
        pinned: value,
        dtype: 'member',
        peerId,
        name: Array.isArray(displayName) ? displayName[0] : displayName,
        avatar: Array.isArray(avatar) ? avatar[0] : avatar,
      })
    )
  }

  // 处理删除好友
  const handleDeleteFriend = () => {
    Alert.alert('删除好友', `确定要删除好友"${displayName || '未知用户'}"吗？`, [
      {
        text: '取消',
        style: 'cancel',
      },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            // TODO: 调用删除好友 API
            await blockFriends({
              body: { memberId: Number(id) },
            })

            Alert.alert('提示', '已成功删除好友', [
              {
                text: '确定',
                onPress: () => {
                  // 返回到上一页
                  router.replace('(main)/friends')
                },
              },
            ])
          } catch (error) {
            console.error('删除好友失败:', error)
            Alert.alert('错误', '删除好友失败，请重试')
          }
        },
      },
    ])
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '对话设置',
        }}
      />

      <ScrollView className="flex-1 bg-[#F5F5F5]">
        {/* 好友信息卡片 */}
        {/* <View className="bg-white px-4 py-6 mb-2">
          <View className="flex-row items-center">
            <Image
              source={avatar ? { uri: avatar } : require('@/assets/images/friends.png')}
              style={{ width: 60, height: 60, borderRadius: 10 }}
            />
            <View className="ml-4 flex-1">
              <Text className="text-lg font-semibold text-[#333]">{displayName || '未知用户'}</Text>
              <Text className="text-sm text-[#999] mt-1">ID: {id || '未知'}</Text>
            </View>
          </View>
        </View> */}

        {/* 设置选项列表 */}
        <View className="bg-white mb-2">
          {/* 置顶聊天 */}
          <TouchableOpacity
            className="flex-row items-center justify-between px-4 py-4 border-b border-[#F0F0F0]"
            onPress={() => handleTogglePin(!isPinned)}
          >
            <View className="flex-row items-center">
              <Icons.Ionicons name="pin" size={22} color="#1677FF" />
              <Text className="text-base text-[#333] ml-3">置顶聊天</Text>
            </View>
            <Switch
              value={isPinned}
              onValueChange={handleTogglePin}
              trackColor={{ false: '#E5E5E5', true: '#1677FF' }}
              thumbColor="#FFFFFF"
            />
          </TouchableOpacity>

          <ClearChatHistoryButton chatKey={chatKey} />

          {/* 消息免打扰（可选） */}
          {/* <TouchableOpacity className="flex-row items-center justify-between px-4 py-4 border-b border-[#F0F0F0]">
            <View className="flex-row items-center">
              <Icons.Ionicons name="notifications-off" size={22} color="#666" />
              <Text className="text-base text-[#333] ml-3">消息免打扰</Text>
            </View>
            <Switch
              value={false}
              onValueChange={() => {}}
              trackColor={{ false: '#E5E5E5', true: '#1677FF' }}
              thumbColor="#FFFFFF"
            />
          </TouchableOpacity> */}
        </View>

        {/* 危险操作区域 */}
        <View className="bg-white mt-2">
          <TouchableOpacity
            className="flex-row items-center justify-center px-4 py-4"
            onPress={handleDeleteFriend}
          >
            <Icons.Ionicons name="trash" size={22} color="#FF3B30" />
            <Text className="text-base text-[#FF3B30] ml-2 font-medium">删除好友</Text>
          </TouchableOpacity>
        </View>

        {/* 底部留白 */}
        <View className="h-8" />
      </ScrollView>
    </>
  )
}
