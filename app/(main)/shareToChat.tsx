import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import { Stack, useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, BackHandler, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import Toast from 'react-native-toast-message'

import { useAppDispatch, useAppSelector, useUserInfo } from '@/hooks'
import useWebSocket from '@/hooks/useWebSocket'
import { Conversation } from '@/services/chat-db'
import { useCreateShareFileMutation, useGetSharedFileMutation } from '@/services/file.service'
import { loadConversationPreviews } from '@/store/slices/messages.slice'
import { screenOptionsHasTitle } from '@/utils'
import {
  clearIncomingShare,
  getIncomingShare,
  pullIncomingShare,
  subscribeIncomingShare,
  type SharedFile,
} from '@/utils/incomingShare'
import { sendSharedFiles, type ShareTarget } from '@/utils/sendSharedFiles'

function formatSize(size: number) {
  if (!size) return ''
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function isImage(file: SharedFile) {
  return file.mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic|heif)$/i.test(file.name)
}

export default function ShareToChatScreen() {
  const router = useRouter()
  const dispatch = useAppDispatch()
  const { userInfo } = useUserInfo()
  const currentUserId = Number(userInfo?.userId || 0)
  const token = useAppSelector((state: any) => state.user.token)
  const { isConnected, sendMessage } = useWebSocket()
  const [createShareFile] = useCreateShareFileMutation()
  const [getSharedFile] = useGetSharedFileMutation()
  const previews = useAppSelector(
    (state: any) => state.messages?.conversationPreviews ?? []
  ) as Conversation[]
  const [files, setFiles] = useState<SharedFile[]>(() => getIncomingShare())
  const [query, setQuery] = useState('')
  const [multi, setMulti] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [sending, setSending] = useState(false)

  useEffect(() => subscribeIncomingShare(() => setFiles(getIncomingShare())), [])

  useFocusEffect(
    useCallback(() => {
      dispatch(loadConversationPreviews())
      if (!getIncomingShare().length) {
        pullIncomingShare().then(next => {
          if (next.length) setFiles(next)
        })
      } else {
        setFiles(getIncomingShare())
      }
    }, [dispatch])
  )

  const list = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return previews
      .filter(item => !(item.dtype === 'member' && currentUserId && item.peerId === currentUserId))
      .filter(item => !keyword || (item.name || '').toLowerCase().includes(keyword))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return (b.lastTime || 0) - (a.lastTime || 0)
      })
  }, [previews, query, currentUserId])

  const close = useCallback(() => {
    clearIncomingShare()
    router.replace('/message')
  }, [router])

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        close()
        return true
      })
      return () => sub.remove()
    }, [close])
  )

  const openChat = useCallback(
    (target: ShareTarget) => {
      clearIncomingShare()
      if (target.dtype === 'group') {
        router.replace({
          pathname: `/chats/groups/${target.peerId}`,
          params: { name: target.name || '群聊', avatar: target.avatar || '' },
        })
        return
      }
      router.replace({
        pathname: `/chats/friends/${target.peerId}`,
        params: { displayName: target.name || '好友', avatar: target.avatar || '' },
      })
    },
    [router]
  )

  const deliver = useCallback(
    (targets: ShareTarget[]) => {
      if (!targets.length || sending) return
      if (!files.length) {
        Alert.alert('提示', '没有可发送的文件')
        return
      }
      if (!isConnected) {
        Alert.alert('提示', '网络连接断开，请稍后重试')
        return
      }
      setSending(true)
      const payload = files
      sendSharedFiles({
        files: payload,
        targets,
        token,
        currentUserId,
        dispatch,
        sendMessage,
        createShareFile,
        getSharedFile,
      }).then(({ failed }) => {
        if (failed) Toast.show({ type: 'error', text2: '有文件发送失败' })
      })
      if (targets.length === 1) {
        openChat(targets[0])
        return
      }
      clearIncomingShare()
      Toast.show({ type: 'success', text2: '已发送' })
      router.replace('/message')
    },
    [
      sending,
      files,
      isConnected,
      token,
      currentUserId,
      dispatch,
      sendMessage,
      createShareFile,
      getSharedFile,
      openChat,
      router,
    ]
  )

  const askSend = useCallback(
    (targets: ShareTarget[]) => {
      const names = targets.map(item => item.name || (item.dtype === 'group' ? '群聊' : '好友'))
      const title = targets.length === 1 ? `发送给 ${names[0]}` : `发送给 ${targets.length} 个聊天`
      const detail = files.length === 1 ? files[0].name : files.map(file => file.name).join('、')
      Alert.alert(title, detail, [
        { text: '取消', style: 'cancel' },
        { text: '发送', onPress: () => deliver(targets) },
      ])
    },
    [files, deliver]
  )

  const onPressRow = (item: Conversation) => {
    if (multi) {
      setSelected(prev =>
        prev.includes(item.chatKey)
          ? prev.filter(key => key !== item.chatKey)
          : [...prev, item.chatKey]
      )
      return
    }
    askSend([item])
  }

  const sendSelected = () => {
    const targets = previews.filter(item => selected.includes(item.chatKey))
    askSend(targets)
  }

  return (
    <View className="flex-1 bg-white">
      <Stack.Screen
        options={{
          ...screenOptionsHasTitle,
          title: '选择聊天',
          gestureEnabled: false,
          headerLeft: () => (
            <Pressable onPress={close} hitSlop={8}>
              <Text style={{ fontSize: 17, color: '#111' }}>关闭</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable
              onPress={() => {
                setMulti(value => !value)
                setSelected([])
              }}
              hitSlop={8}
            >
              <Text style={{ fontSize: 17, color: '#1677FF' }}>{multi ? '取消' : '多选'}</Text>
            </Pressable>
          ),
        }}
      />

      <View className="px-4 pt-2 pb-2">
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="搜索"
          placeholderTextColor="#9CA3AF"
          className="bg-[#F3F4F6] rounded-lg px-3 py-2 text-base text-[#111]"
        />
      </View>

      <FilePreview files={files} />

      <FlashList
        data={list}
        keyExtractor={item => item.chatKey}
        estimatedItemSize={64}
        extraData={`${multi}:${selected.join(',')}`}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onPressRow(item)}
            className="flex-row items-center px-4 bg-white"
          >
            {multi ? <CheckMark on={selected.includes(item.chatKey)} /> : null}
            <Image
              style={{ width: 45, height: 45, borderRadius: 8, marginVertical: 10 }}
              contentFit="cover"
              source={
                item.avatar
                  ? { uri: item.avatar, width: 88, height: 88 }
                  : require('@/assets/images/friends.png')
              }
            />
            <View className="flex-1 ml-3 py-3 border-b border-black/5">
              <Text className="text-base text-[#333]" numberOfLines={1}>
                {item.name || (item.dtype === 'group' ? '群聊' : '好友')}
              </Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          <View className="items-center py-16">
            <Text className="text-gray-400">{files.length ? '暂无会话' : '没有可发送的文件'}</Text>
          </View>
        }
      />

      {multi ? (
        <View className="border-t border-black/5 px-4 py-3 flex-row items-center justify-between">
          <Text className="text-[#666]">已选择 {selected.length}</Text>
          <Pressable onPress={sendSelected} disabled={!selected.length || sending}>
            <Text
              style={{ fontSize: 17, color: selected.length && !sending ? '#1677FF' : '#C4C4C4' }}
            >
              发送
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  )
}

function FilePreview({ files }: { files: SharedFile[] }) {
  if (!files.length) return null
  return (
    <View className="px-4 pb-2 border-b border-black/5">
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {files.map(file =>
          isImage(file) ? (
            <Image
              key={file.uri}
              source={{ uri: file.uri }}
              style={{ width: 64, height: 64, borderRadius: 8, marginRight: 8 }}
              contentFit="cover"
            />
          ) : (
            <View
              key={file.uri}
              className="bg-[#F5F5F5] rounded-lg px-3 py-2 mr-2 justify-center"
              style={{ maxWidth: 180, minHeight: 64 }}
            >
              <Text numberOfLines={2} className="text-sm text-[#333]">
                {file.name}
              </Text>
              {file.size ? (
                <Text className="text-xs text-[#999] mt-1">{formatSize(file.size)}</Text>
              ) : null}
            </View>
          )
        )}
      </ScrollView>
    </View>
  )
}

function CheckMark({ on }: { on: boolean }) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 1.5,
        borderColor: on ? '#1677FF' : '#D0D0D0',
        backgroundColor: on ? '#1677FF' : 'transparent',
        marginRight: 12,
      }}
    />
  )
}
