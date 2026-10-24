import { Image } from 'expo-image'
import { Stack } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { View, StyleSheet, Text, ActivityIndicator } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

import { Button } from '@/components/common/Buttons'
import { useGetInviteCodeMutation, useRenewInviteCodeMutation } from '@/services'
import { screenOptionsHasTitleBack } from '@/utils'

const POLL_INTERVAL_MS = 60_000

type InvitePayload = {
  code: string
  life: number
  orgName: string
}

function parseInvitePayload(res: any): InvitePayload | null {
  const payload = res?.data?.data ?? res?.data
  const code = payload?.code
  if (!code) return null
  const life = Number(payload.life)
  return {
    code: String(code),
    life: Number.isFinite(life) ? life : 0,
    orgName: payload?.org?.name || '我的小组',
  }
}

export default function QrPageScreen() {
  const [invite, setInvite] = useState<InvitePayload | null>(null)
  const [noPermission, setNoPermission] = useState(false)
  const fetchingRef = useRef(false)
  const inviteRef = useRef<InvitePayload | null>(null)
  const [getInviteCode, { isLoading }] = useGetInviteCodeMutation()
  const [renewInviteCode, { isLoading: isRenewing }] = useRenewInviteCodeMutation()

  inviteRef.current = invite

  const applyInvite = useCallback((payload: InvitePayload | null) => {
    setInvite(payload)
    setNoPermission(!payload)
  }, [])

  const fetchInvite = useCallback(
    async (renew = false) => {
      if (fetchingRef.current) return
      fetchingRef.current = true
      try {
        const res = renew ? await renewInviteCode().unwrap() : await getInviteCode().unwrap()
        applyInvite(parseInvitePayload(res))
      } catch {
        if (!inviteRef.current) applyInvite(null)
      } finally {
        fetchingRef.current = false
      }
    },
    [applyInvite, getInviteCode, renewInviteCode]
  )

  useEffect(() => {
    fetchInvite(false)
    const timer = setInterval(() => {
      fetchInvite(false)
    }, POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [fetchInvite])

  const qrValue = invite?.code ? JSON.stringify({ code: invite.code }) : ''

  return (
    <>
      <Stack.Screen
        options={{
          title: '我的邀请码',
          ...screenOptionsHasTitleBack,
        }}
      />
      <View style={styles.container}>
        {isLoading && !invite ? (
          <ActivityIndicator color="#1677FF" />
        ) : noPermission || !invite ? (
          <Text className="text-[#5B5B5B] text-base">暂无邀请权限</Text>
        ) : (
          <>
            <View className="flex-row items-center justify-center">
              <Image
                source={require('@/assets/images/friends.png')}
                style={{ width: 44, height: 44 }}
                className="inline-block mb-1"
              />
              <Text className="text-xl font-semibold ml-4">{invite.orgName}</Text>
            </View>
            <View className="items-center justify-center mt-10 mb-8">
              <QRCode
                key={invite.code}
                value={qrValue}
                size={224}
                color="#000000"
                backgroundColor="#ffffff"
              />
            </View>
            <View className="items-center w-full flex-row justify-between px-14">
              {invite.code.split('').map((item, index) => (
                <Text
                  className="color-[#1677FF] font-semibold"
                  style={{ fontSize: 32 }}
                  key={index}
                >
                  {item}
                </Text>
              ))}
            </View>
            <View className="flex-row w-full items-center justify-center mt-3">
              <Text style={styles.boldfont}>扫一扫</Text>
              <Text style={styles.normarlfont}>或</Text>
              <Text style={styles.boldfont}>输入邀请码</Text>
              <Text style={styles.normarlfont}>加入组织</Text>
            </View>
            <View className="w-full items-center justify-center mt-24">
              <Text className="color-[#5B5B5B] mb-6">剩余可用次数：{invite.life}</Text>
              <Button onPress={() => fetchInvite(true)} isLoading={isRenewing}>
                强制刷新
              </Button>
            </View>
          </>
        )}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
  },
  boldfont: {
    fontWeight: 600,
    fontSize: 16,
    color: '#181818',
    marginLeft: 5,
    marginRight: 5,
  },
  normarlfont: {
    fontWeight: 400,
    fontSize: 16,
    color: '#181818',
  },
})
