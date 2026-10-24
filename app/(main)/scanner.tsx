import { useRouter, Stack } from 'expo-router'
import { useRef, useState } from 'react'
import { View, StyleSheet, Alert } from 'react-native'

import BarcodeScanner from '@/components/BarcodeScanner'
import { useJoinOrgMutation } from '@/services'
import { screenOptionsHasTitleBack } from '@/utils'

function parseInviteCode(raw: string) {
  try {
    const parsed = JSON.parse(raw)
    if (parsed?.code) return String(parsed.code)
  } catch {
    // 纯邀请码
  }
  return String(raw || '').trim()
}

export default function ScannerScreen() {
  const router = useRouter()
  const joiningRef = useRef(false)
  const [scanKey, setScanKey] = useState(0)
  const [joinOrg] = useJoinOrgMutation()

  const handleBarCodeScanned = async ({ data }: { type?: string; data: string }) => {
    if (joiningRef.current) return
    const code = parseInviteCode(data)
    if (!code) {
      Alert.alert('提示', '未识别到邀请码', [
        { text: '再次扫描', onPress: () => setScanKey(key => key + 1) },
      ])
      return
    }

    joiningRef.current = true
    try {
      await joinOrg({ code }).unwrap()
      Alert.alert('提示', '加入组织成功', [{ text: '确定', onPress: () => router.back() }])
    } catch (err: any) {
      Alert.alert('提示', err?.data?.msg || err?.msg || '加入组织失败', [
        { text: '再次扫描', onPress: () => setScanKey(key => key + 1) },
      ])
    } finally {
      joiningRef.current = false
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: '扫一扫',
          ...screenOptionsHasTitleBack,
        }}
      />
      <View style={styles.container}>
        <BarcodeScanner key={scanKey} onBarCodeScanned={handleBarCodeScanned} />
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
})
