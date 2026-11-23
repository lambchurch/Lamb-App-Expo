import { Image } from 'expo-image'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo } from 'react'
import { TouchableOpacity, View, Text, ScrollView, Switch, Alert } from 'react-native'

import ClearChatHistoryButton from '@/components/chat/ClearChatHistoryButton'
import Icons from '@/components/common/Icons'
import { useAppDispatch, useAppSelector } from '@/hooks'
import { useQuitGroupMutation } from '@/services'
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
  const groupId = Number(id)
  const [quitGroup, { data, isSuccess, isError, isLoading, error }] = useQuitGroupMutation()
  const chatKey = useMemo(() => (groupId ? getChatKey('group', groupId) : ''), [groupId])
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
        dtype: 'group',
        peerId: groupId,
        name: Array.isArray(displayName) ? displayName[0] : displayName,
        avatar: Array.isArray(avatar) ? avatar[0] : avatar,
      })
    )
  }

  // 处理删除好友
  const handleDeleteFriend = () => {
    Alert.alert('退出群聊', `确定要退出群聊"${displayName || '未知群聊'}"吗？`, [
      {
        text: '取消',
        style: 'cancel',
      },
      {
        text: '退出',
        style: 'destructive',
        onPress: async () => {
          try {
            // TODO: 退出群聊 API
            const formData = new FormData()
            formData.append('groupId', id)
            await quitGroup({
              body: formData,
            })

            Alert.alert('提示', '已成功退出群聊', [
              {
                text: '确定',
                onPress: () => {
                  // 返回到上一页
                  router.replace('(main)/friends')
                },
              },
            ])
          } catch (error) {
            console.error('退出群聊失败:', error)
            Alert.alert('错误', '退出群聊失败，请重试')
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
            <Text className="text-base text-[#FF3B30] ml-2 font-medium">退出群聊</Text>
          </TouchableOpacity>
        </View>

        {/* 底部留白 */}
        <View className="h-8" />
      </ScrollView>
    </>
  )
}
