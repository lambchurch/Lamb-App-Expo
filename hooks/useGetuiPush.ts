import { useEffect } from 'react'
import { AppState } from 'react-native'

import { useAppSelector } from './useRedux'

import {
  bindGetuiDevice,
  getStoredGetuiCid,
  hasGetuiPrivacyAgreed,
  setGetuiDeviceBindEnabled,
  startGetuiAfterConsent,
  subscribeGetuiEvents,
  resyncAppIconBadge,
  syncAppIconBadge,
} from '@/services/getui'

export function useGetuiPush() {
  const token = useAppSelector((state: any) => state.user.token) as string
  const unreadTotal = useAppSelector((state: any) =>
    (state.messages?.conversationPreviews || []).reduce((sum: number, item: any) => {
      if (item?.muted) return sum
      return sum + (Number(item?.unread) || 0)
    }, 0)
  )

  useEffect(() => {
    if (!token) return

    let cancelled = false
    setGetuiDeviceBindEnabled(true)
    const unsubscribe = subscribeGetuiEvents()

    ;(async () => {
      const agreed = await hasGetuiPrivacyAgreed()
      if (cancelled || (!agreed && !token)) return
      await startGetuiAfterConsent()
      if (cancelled) return
      const existing = await getStoredGetuiCid()
      if (existing) await bindGetuiDevice(existing)
    })()

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [token])

  useEffect(() => {
    syncAppIconBadge(unreadTotal)
  }, [unreadTotal])

  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') resyncAppIconBadge()
    })
    return () => sub.remove()
  }, [])
}
