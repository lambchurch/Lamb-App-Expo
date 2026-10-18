import { useRouter, Stack } from 'expo-router'
import React, { useEffect, useRef, useState } from 'react'
import { Image } from 'expo-image'
import { View, StyleSheet, Alert, Text } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

import BarcodeScanner from '@/components/BarcodeScanner'
import { screenOptionsHasTitleBack } from '@/utils'
const QrPageScreen = () => {
  const router = useRouter()
  const qrcode = '765965'
  const [time, setTime] = useState(60)
  const [key, setKey] = useState(0)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // 计算过期时间戳 (当前时间 + 60秒)
  const getExpiryTime = () => {
    return Date.now() + 60000 // 60秒后过期
  }
  const [expiryTime, setExpiryTime] = useState(getExpiryTime())
  useEffect(() => {
    // 启动倒计时
    timerRef.current = setInterval(() => {
      setTime(prevTime => {
        if (prevTime <= 1) {
          // 当倒计时结束时，重置为60秒
          setKey(prevKey => prevKey + 1)
          setExpiryTime(getExpiryTime())
          return 60
        }
        return prevTime - 1
      })
    }, 1000)

    // 清理定时器
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current)
      }
    }
  }, [])
  const qrContent = JSON.stringify({
    code: qrcode,
    expiry: expiryTime,
  })

  return (
    <>
      <Stack.Screen
        options={{
          title: '我的邀请码',
          ...screenOptionsHasTitleBack,
        }}
      />
      <View style={styles.container}>
        <View className="flex-row items-center justify-center">
          <Image
            source={require('@/assets/images/friends.png')} // 静态资源路径
            style={{ width: 44, height: 44 }}
            className="inline-block  mb-1"
          />
          <Text className="text-xl font-semibold ml-4">我的小组</Text>
        </View>
        <View className=" items-center justify-center mt-10 mb-8">
          <QRCode
            key={key}
            value={qrContent} // 二维码内容
            size={224} // 56 * 4 (对应 w-56)
            color="#000000"
            backgroundColor="#ffffff"
          />
        </View>
        <View className="items-center w-full flex-row justify-between px-14">
          {qrcode.split('').map((item, index) => {
            return (
              <Text className=" color-[#1677FF] font-semibold" style={{ fontSize: 32 }} key={index}>
                {item}
              </Text>
            )
          })}
        </View>
        <View className="flex-row w-full items-center justify-center mt-3">
          <Text style={styles.boldfont}>扫一扫</Text>
          <Text style={styles.normarlfont}>或</Text>
          <Text style={styles.boldfont}>输入邀请码</Text>
          <Text style={styles.normarlfont}>加入组织</Text>
        </View>
        <View className="w-full items-center justify-center mt-32">
          <Text className="color-[#5B5B5B]">{time}s后刷新</Text>
        </View>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
    justifyContent: 'center',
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

export default QrPageScreen
