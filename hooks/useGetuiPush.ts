import { useEffect } from 'react'

import { useAppSelector } from './useRedux'

import {
  bindGetuiDevice,
  getStoredGetuiCid,
  hasGetuiPrivacyAgreed,
  rememberGetuiCid,
  setGetuiDeviceBindEnabled,
  startGetuiAfterConsent,
  subscribeGetuiEvents,
} from '@/services/getui'

export function useGetuiPush() {
  const token = useAppSelector((state: any) => state.user.token) as string

  useEffect(() => {
    if (!token) return

    let cancelled = false
    setGetuiDeviceBindEnabled(true)
    const unsubscribe = subscribeGetuiEvents(cid => {
      rememberGetuiCid(cid)
      bindGetuiDevice(cid)
    })

    ;(async () => {
      const agreed = await hasGetuiPrivacyAgreed()
      if (cancelled || (!agreed && !token)) return
      await startGetuiAfterConsent()
      if (cancelled) return
      const existing = await getStoredGetuiCid()
      if (existing) {
        await rememberGetuiCid(existing)
        await bindGetuiDevice(existing)
      }
    })()

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [token])
}
