import React, { useState, useRef } from 'react'
import { View, TextInput, StyleSheet, TouchableOpacity, Text } from 'react-native'

interface VerificationCodeInputProps {
  length?: number // 验证码长度，默认6位
  onCodeFilled: (code: string) => void // 输入完成回调
  onResend: () => void // 重新发送验证码
}

const VerificationCodeInput = ({
  length = 6,
  onCodeFilled,
  onResend,
}: VerificationCodeInputProps) => {
  const [code, setCode] = useState<string[]>(Array(length).fill(''))
  const inputs = useRef<TextInput[]>([])

  const handleChangeText = (text: string, index: number) => {
    if (text === '') return

    const newCode = [...code]
    newCode[index] = text
    setCode(newCode)

    // 自动跳转到下一个输入框
    if (index < length - 1 && text !== '') {
      inputs.current[index + 1]?.focus()
    }

    // 如果填满了，触发回调
    if (newCode.every(digit => digit !== '')) {
      onCodeFilled(newCode.join(''))
    }
  }

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && index > 0 && code[index] === '') {
      inputs.current[index - 1]?.focus()
    }
  }

  const handleResend = () => {
    setCode(Array(length).fill(''))
    onResend()
  }

  return (
    <View style={styles.container}>
      <View style={styles.codeInputContainer}>
        {code.map((digit, index) => (
          <TextInput
            key={index}
            ref={ref => (inputs.current[index] = ref as TextInput)}
            style={styles.input}
            keyboardType="number-pad"
            maxLength={1}
            value={digit}
            onChangeText={text => handleChangeText(text, index)}
            onKeyPress={e => handleKeyPress(e, index)}
            autoFocus={index === 0}
          />
        ))}
      </View>

      <TouchableOpacity onPress={handleResend} style={styles.resendButton}>
        <Text style={styles.resendButtonText}>重新获取验证码</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginTop: 20,
  },
  codeInputContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 15,
  },
  input: {
    width: 40,
    height: 50,
    marginHorizontal: 8,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 20,
    color: '#000',
    backgroundColor: '#f9f9f9',
  },
  resendButton: {
    paddingVertical: 10,
  },
  resendButtonText: {
    color: '#1677FF',
    fontSize: 14,
  },
})
