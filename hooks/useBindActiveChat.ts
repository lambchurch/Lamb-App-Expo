import { useEffect } from 'react'

import { useAppDispatch } from './useRedux'

import { closeChat, openChat } from '@/store/slices/messages.slice'

export function useBindActiveChat(params: {
  ready: boolean
  chatKey: string
  dtype: string
  peerId: number
  name?: string
  avatar?: string
}) {
  const dispatch = useAppDispatch()
  const { ready, chatKey, dtype, peerId, name, avatar } = params

  useEffect(() => {
    if (!ready || !chatKey) return
    dispatch(openChat({ chatKey, dtype, peerId, name, avatar }))
    return () => {
      dispatch(closeChat(chatKey))
    }
  }, [ready, chatKey, dtype, peerId, name, avatar, dispatch])
}
