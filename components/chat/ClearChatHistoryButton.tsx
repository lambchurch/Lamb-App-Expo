import { useState } from 'react'
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAppDispatch } from '@/hooks'
import { clearChatHistory } from '@/store/slices/messages.slice'

export default function ClearChatHistoryButton({ chatKey }: { chatKey: string }) {
  const dispatch = useAppDispatch()
  const insets = useSafeAreaInsets()
  const [visible, setVisible] = useState(false)
  const [clearing, setClearing] = useState(false)

  const close = () => {
    if (clearing) return
    setVisible(false)
  }

  const confirm = async () => {
    if (!chatKey || clearing) return
    setClearing(true)
    try {
      await dispatch(clearChatHistory(chatKey)).unwrap()
    } finally {
      setClearing(false)
      setVisible(false)
    }
  }

  return (
    <>
      <Pressable className="items-center px-4 py-4" onPress={() => chatKey && setVisible(true)}>
        <Text className="text-base text-[#FF3B30]">清空聊天记录</Text>
      </Pressable>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <Pressable className="flex-1 justify-end bg-black/40" onPress={close}>
          <Pressable className="bg-white" onPress={() => {}}>
            <Pressable className="h-14 items-center justify-center" onPress={confirm}>
              {clearing ? (
                <ActivityIndicator color="#FF3B30" />
              ) : (
                <Text className="text-[17px] text-[#FF3B30]">清空聊天记录</Text>
              )}
            </Pressable>
          </Pressable>
          <View className="h-2 bg-[#EDEDED]" />
          <Pressable
            className="items-center bg-white pt-4"
            style={{ paddingBottom: Math.max(insets.bottom, 16) }}
            onPress={close}
          >
            <Text className="text-[17px] text-[#111]">取消</Text>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  )
}
