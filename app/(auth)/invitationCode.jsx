import { Stack, useRouter } from 'expo-router'
import { useState, useRef } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native'

import { useJoinOrgMutation } from '@/services'
import { plainHeaderItems, screenDefaultOptions } from '@/utils'

export default function InvitationCodeScreen() {
  const router = useRouter()
  const [code, setCode] = useState(['', '', '', '', '', ''])
  const inputs = useRef([])
  const joiningRef = useRef(false)
  const [joinOrg, { isLoading: isJoining }] = useJoinOrgMutation()

  // 处理输入变化
  const handleChangeText = (text, index) => {
    const newCode = [...code]

    // 如果输入为空，清空当前位
    if (text === '') {
      newCode[index] = ''
      setCode(newCode)
      return
    }

    // 只取最后一个字符（防止粘贴多个字符）
    const lastChar = text.slice(-1)

    // 限制只能输入数字
    if (!/^\d$/.test(lastChar)) {
      return
    }

    newCode[index] = lastChar
    setCode(newCode)

    // 自动跳转到下一个输入框
    if (index < 5 && lastChar !== '') {
      setTimeout(() => {
        inputs.current[index + 1]?.focus()
      }, 10)
    }
  }

  // 处理删除键
  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace') {
      const newCode = [...code]

      // 如果当前位有值，清空当前位
      if (newCode[index] !== '') {
        newCode[index] = ''
        setCode(newCode)
      }
      // 如果当前位为空且不是第一位，跳转到前一位并清空
      else if (index > 0) {
        newCode[index - 1] = ''
        setCode(newCode)
        setTimeout(() => {
          inputs.current[index - 1]?.focus()
        }, 10)
      }
    }
  }

  // 清空所有输入
  const handleClear = () => {
    setCode(['', '', '', '', '', ''])
    inputs.current[0]?.focus()
  }

  const goToMessage = () => {
    if (router.canDismiss()) {
      router.dismissAll()
    }
    router.replace('/message')
  }

  // 提交邀请码
  const handleSubmit = async invitationCode => {
    if (joiningRef.current) return
    joiningRef.current = true
    try {
      await joinOrg({ code: invitationCode }).unwrap()
      goToMessage()
    } catch (err) {
      Alert.alert('提示', err?.data?.msg || err?.msg || '加入组织失败')
    } finally {
      joiningRef.current = false
    }
  }

  // 跳过
  const handleSkip = () => {
    goToMessage()
  }

  const skipButton = (
    <Pressable onPress={handleSkip} hitSlop={12}>
      <Text className="text-black" style={{ fontSize: 20 }}>
        跳过
      </Text>
    </Pressable>
  )

  return (
    <>
      <Stack.Screen
        options={{
          ...screenDefaultOptions,
          headerRight: () => skipButton,
          unstable_headerRightItems: () => plainHeaderItems(skipButton),
        }}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 bg-white"
      >
        {/* 主要内容 */}
        <View className="flex-1 px-8">
          {/* 标题 */}
          <View className="items-center mt-12 mb-8">
            <Text className="text-2xl font-bold text-[#333] mb-3">输入邀请码</Text>
            <Text className="text-[#999] text-base text-center">请输入您的邀请码以加入组织</Text>
          </View>

          {/* 邀请码输入框 */}
          <View className="flex-row justify-center my-12">
            {code.map((digit, index) => (
              <TextInput
                key={index}
                ref={ref => (inputs.current[index] = ref)}
                className="w-12 h-14 mx-2 border-2 rounded-xl text-center text-2xl font-semibold bg-[#F8F8F8]"
                style={{
                  borderColor: digit ? '#1677FF' : '#E5E5E5',
                  color: '#333',
                  textAlign: 'center',
                  textAlignVertical: 'center',
                  lineHeight: 29,
                }}
                keyboardType="numeric"
                maxLength={1}
                value={digit}
                onChangeText={text => handleChangeText(text, index)}
                onKeyPress={e => handleKeyPress(e, index)}
                autoFocus={index === 0}
                selectTextOnFocus
                placeholder=""
              />
            ))}
          </View>

          {/* 提示信息 */}
          <View className="items-center mt-8">
            <Text className="text-[#999] text-sm text-center">邀请码通常为 6 位数字</Text>
          </View>

          {/* 确认按钮 */}
          <TouchableOpacity
            className={`mt-16 py-4 rounded-xl items-center ${
              code.every(d => d !== '') && !isJoining ? 'bg-[#1677FF]' : 'bg-[#E5E5E5]'
            }`}
            disabled={!code.every(d => d !== '') || isJoining}
            onPress={() => handleSubmit(code.join(''))}
          >
            <Text className="text-white text-lg font-semibold">{isJoining ? '加入中...' : '确认'}</Text>
          </TouchableOpacity>

          {/* 清空按钮 */}
          {code.some(d => d !== '') && (
            <TouchableOpacity className="mt-6 py-3 items-center" onPress={handleClear}>
              <Text className="text-[#999] text-base">清空重填</Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </>
  )
}
