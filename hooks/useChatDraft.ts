import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef } from 'react'

import { useAppDispatch } from './useRedux'

import { getConversation } from '@/services/chat-db'
import { saveChatDraft } from '@/store/slices/messages.slice'

type Options = {
  chatKey: string
  dtype: string
  peerId: number
  name?: string
  avatar?: string
  inputText: string
  setInputText: (text: string) => void
}

export function useChatDraft({
  chatKey,
  dtype,
  peerId,
  name,
  avatar,
  inputText,
  setInputText,
}: Options) {
  const dispatch = useAppDispatch()
  const textRef = useRef(inputText)
  textRef.current = inputText
  const readyRef = useRef(false)
  const metaRef = useRef({ chatKey, dtype, peerId, name, avatar })
  metaRef.current = { chatKey, dtype, peerId, name, avatar }

  useEffect(() => {
    let cancelled = false
    readyRef.current = false
    getConversation(chatKey)
      .then(row => {
        if (cancelled) return
        const draft = row?.draft || ''
        if (draft && !textRef.current) {
          textRef.current = draft
          setInputText(draft)
        }
        readyRef.current = true
      })
      .catch(() => {
        if (!cancelled) readyRef.current = true
      })
    return () => {
      cancelled = true
    }
  }, [chatKey, setInputText])

  const persist = useCallback(
    (draft: string) => {
      const meta = metaRef.current
      if (!meta.chatKey || !meta.peerId) return
      dispatch(
        saveChatDraft({
          chatKey: meta.chatKey,
          dtype: meta.dtype,
          peerId: meta.peerId,
          name: meta.name,
          avatar: meta.avatar,
          draft,
        })
      )
    },
    [dispatch]
  )

  useFocusEffect(
    useCallback(() => {
      return () => {
        if (!readyRef.current) return
        persist(textRef.current)
      }
    }, [persist])
  )

  const clearDraft = useCallback(() => {
    textRef.current = ''
    readyRef.current = true
    persist('')
  }, [persist])

  return { clearDraft }
}
