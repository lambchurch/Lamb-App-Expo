import { router } from 'expo-router'
import { DeviceEventEmitter } from 'react-native'

type PushExtras = {
  dtype: string
  destination: string | number
  name?: string
  avatar?: string
}

export const HISTORY_RESYNC_EVENT = 'im:resync-history'

let lastOpened = ''
let lastResyncAt = 0

export function openPushConversation(extras: PushExtras) {
  const id = String(extras.destination || '')
  if (!id) return
  const dtype = extras.dtype === 'group' ? 'group' : 'member'
  const key = `${dtype}:${id}`
  const now = Date.now()
  if (now - lastResyncAt > 400) {
    lastResyncAt = now
    DeviceEventEmitter.emit(HISTORY_RESYNC_EVENT)
  }
  if (lastOpened === key) return
  lastOpened = key
  setTimeout(() => {
    lastOpened = ''
  }, 800)

  if (dtype === 'group') {
    router.push({
      pathname: `/chats/groups/${id}`,
      params: {
        name: extras.name || '群聊',
        avatar: extras.avatar || '',
      },
    })
    return
  }

  router.push({
    pathname: `/chats/friends/${id}`,
    params: {
      displayName: extras.name || '好友',
      avatar: extras.avatar || '',
    },
  })
}
