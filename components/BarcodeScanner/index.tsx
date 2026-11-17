import { CameraView, Camera } from 'expo-camera'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  Animated,
  Alert,
  Dimensions,
  useWindowDimensions,
} from 'react-native'

const SCREEN = Dimensions.get('window')
const SCAN_SIZE = 250
const SCAN_TOP = 100
const SCAN_LEFT = (SCREEN.width - SCAN_SIZE) / 2
const MASK_COLOR = 'rgba(0, 0, 0, 0.55)'

const BarcodeScanner = ({ onBarCodeScanned, scanning = true }) => {
  console.log('BarcodeScanner', onBarCodeScanned)
  const [hasPermission, setHasPermission] = useState<boolean | null>(null)
  const [scanned, setScanned] = useState(false)
  const cameraRef = useRef(null)
  const router = useRouter()
  const { fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, 1.6)
  // 扫描线动画
  const scanLinePosition = useRef(new Animated.Value(0)).current
  useEffect(() => {
    ;(async () => {
      try {
        const { status } = await Camera.requestCameraPermissionsAsync()
        setHasPermission(status === 'granted')
      } catch (err) {
        console.error('未取得相机权限:', err)
        setHasPermission(false)
      }
    })()
  }, [])
  // 启动扫描线动画
  useEffect(() => {
    const startScanAnimation = () => {
      scanLinePosition.setValue(0)
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanLinePosition, {
            toValue: 245, // 扫描框高度
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(scanLinePosition, {
            toValue: 0,
            duration: 0, // 瞬间回到顶部
            useNativeDriver: true,
          }),
        ])
      ).start()
    }

    startScanAnimation()

    return () => {
      // 清理动画
      scanLinePosition.stopAnimation()
    }
  }, [scanLinePosition])
  const handleBarCodeScanned = ({ type, data }) => {
    if (scanning && !scanned) {
      setScanned(true)
      if (onBarCodeScanned) {
        onBarCodeScanned({ type, data })
      }
    }
  }

  if (hasPermission === null) {
    return (
      <View style={styles.container}>
        <Text>请求相机权限</Text>
      </View>
    )
  }

  if (hasPermission === false) {
    return (
      <View style={styles.container}>
        <Text>没有相机权限</Text>
        {/* <Button onPress={() => Camera.requestCameraPermissionsAsync()}>请求权限</Button> */}
      </View>
    )
  }

  // 从相册选择图片
  const pickImageFromGallery = async () => {
    // 请求相册权限
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync()

    if (permissionResult.granted === false) {
      Alert.alert('需要相册权限才能选择图片')
      return
    }

    // 启动图片选择器
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 1,
    })

    if (!result.canceled) {
      console.log('Selected image:', result.assets[0].uri)
      // 在这里处理选中的图片，例如可以使用 expo-barcode-scanner 解析图片中的二维码
      // 解析图片中的二维码
      try {
        const barcodes = await Camera.scanFromURLAsync(result.assets[0].uri)
        if (barcodes && barcodes.length > 0) {
          // 处理扫描到的二维码数据
          const barcode = barcodes[0]
          console.log('Barcode found:', barcode)

          // 调用处理函数
          if (onBarCodeScanned) {
            onBarCodeScanned({
              type: barcode.type,
              data: barcode.data,
            })
          }
        } else {
          Alert.alert('未找到二维码')
        }
      } catch (error) {
        console.error('Error scanning barcode from image:', error)
        Alert.alert('扫描失败')
      }
    }
  }

  return (
    <View style={styles.container}>
      <CameraView
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
        barcodeScannerSettings={{
          barcodeTypes: ['qr', 'datamatrix'],
        }}
        style={styles.camera}
        ref={cameraRef}
      />

      <View
        style={[styles.mask, { top: 0, left: 0, right: 0, height: SCAN_TOP }]}
        pointerEvents="none"
      />
      <View
        style={[styles.mask, { top: SCAN_TOP, left: 0, width: SCAN_LEFT, height: SCAN_SIZE }]}
        pointerEvents="none"
      />
      <View
        style={[styles.mask, { top: SCAN_TOP, right: 0, width: SCAN_LEFT, height: SCAN_SIZE }]}
        pointerEvents="none"
      />
      <View
        style={[styles.mask, { top: SCAN_TOP + SCAN_SIZE, left: 0, right: 0, bottom: 0 }]}
        pointerEvents="none"
      />

      <View style={styles.scanFrame} pointerEvents="none">
        <Animated.View
          style={[styles.scanLine, { transform: [{ translateY: scanLinePosition }] }]}
        />
        <View style={[styles.corner, styles.topLeft]} />
        <View style={[styles.corner, styles.topRight]} />
        <View style={[styles.corner, styles.bottomLeft]} />
        <View style={[styles.corner, styles.bottomRight]} />
      </View>

      <View style={styles.instructionContainer} pointerEvents="none">
        <Text
          allowFontScaling={false}
          style={[
            styles.instructionText,
            { fontSize: Math.round(16 * scale), lineHeight: Math.round(22 * scale) },
          ]}
        >
          将二维码放入框内，即可自动扫描
        </Text>
      </View>

      {/* 底部信息区域 */}
      <View style={styles.bottomContainer}>
        <TouchableOpacity
          onPress={() => {
            router.push('/qrPage')
          }}
        >
          <View style={styles.buttonContainer}>
            <View style={styles.iconButton}>
              <Image
                style={[styles.icon, { tintColor: '#DCDCDC' }]}
                source={require('@/assets/icons/icon_app.png')}
              />
            </View>
            <Text
              allowFontScaling={false}
              style={[
                styles.buttonText,
                { fontSize: Math.round(14 * scale), lineHeight: Math.round(20 * scale) },
              ]}
            >
              我的邀请码
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity onPress={pickImageFromGallery}>
          <View style={styles.buttonContainer}>
            <View style={[styles.iconButton, styles.shadow]}>
              <Image
                style={[styles.icon, { tintColor: '#DCDCDC' }]}
                source={require('@/assets/icons/photos.png')}
              />
            </View>
            <Text
              allowFontScaling={false}
              style={[
                styles.buttonText,
                { fontSize: Math.round(14 * scale), lineHeight: Math.round(20 * scale) },
              ]}
            >
              相册
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: SCREEN.width,
    height: SCREEN.height,
  },
  mask: {
    position: 'absolute',
    backgroundColor: MASK_COLOR,
  },
  scanFrame: {
    position: 'absolute',
    top: SCAN_TOP,
    left: SCAN_LEFT,
    width: SCAN_SIZE,
    height: SCAN_SIZE,
    borderWidth: 2,
    borderColor: '#10B981',
  },
  scanLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: '#10B981',
  },
  corner: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderColor: '#10B981',
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
  },
  instructionContainer: {
    position: 'absolute',
    top: SCAN_TOP + SCAN_SIZE + 16,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  instructionText: {
    color: 'white',
    fontSize: 16,
    textAlign: 'center',
  },
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 60,
    paddingHorizontal: 40,
  },
  buttonContainer: {
    alignItems: 'center',
  },
  iconButton: {
    backgroundColor: 'rgba(217, 217, 217, 0.2)',
    borderRadius: 32.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    height: 65,
    width: 65,
  },
  icon: {
    width: 32,
    height: 32,
  },
  buttonText: {
    fontSize: 14,
    color: '#D8D8D8',
  },
  shadow: {
    shadowColor: 'rgba(0, 0, 0, 0.25)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 1.41,
    elevation: 2,
  },
})

export default BarcodeScanner
