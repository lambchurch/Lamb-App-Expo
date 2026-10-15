import { useRouter, Stack } from 'expo-router'
import React from 'react'
import { View, StyleSheet, Alert } from 'react-native'

import BarcodeScanner from '@/components/BarcodeScanner'
import { screenOptionsHasTitleBack } from '@/utils'
const ScannerScreen = () => {
  const router = useRouter()

  const handleBarCodeScanned = ({ type, data }) => {
    Alert.alert(
      '扫码结果',
      `类型: ${type}\n数据: ${data}`,
      [
        {
          text: '确定',
          onPress: () => {},
        },
        {
          text: '再次扫描',
          onPress: () => {}, // 重新扫描已在组件内部处理
        },
      ],
      {
        cancelable: true, // Android 特有，是否可以通过点击外部关闭
        onDismiss: () => {}, // Android 特有，对话框关闭时的回调
      }
    )

    // 处理特定类型的二维码
    console.log('扫码类型:', type)
    console.log('扫码数据:', data)

    // 示例：如果是网址，可以打开浏览器
    if (data.startsWith('http')) {
      // 可以使用 Linking.openURL(data) 打开链接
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
        <BarcodeScanner onBarCodeScanned={handleBarCodeScanned} />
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

export default ScannerScreen
