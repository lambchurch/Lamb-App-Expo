import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition'
import { forwardRef, useCallback, useEffect, useRef, useState } from 'react'
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Toast from 'react-native-toast-message'

import Icons from '@/components/common/Icons'
import { emojis } from '@/components/emojis'

const LINE_HEIGHT = 22
const TWO_LINE_HEIGHT = LINE_HEIGHT * 2
const INPUT_PAD_Y = Platform.OS === 'android' ? 0 : 4
const MIN_BOX_HEIGHT = LINE_HEIGHT + (Platform.OS === 'android' ? 10 : INPUT_PAD_Y * 2)
const MAX_BOX_HEIGHT = TWO_LINE_HEIGHT + (Platform.OS === 'android' ? 4 : INPUT_PAD_Y * 2)
const INPUT_PAD_X = 12

interface Props {
  value: string
  onChangeText: (text: string) => void
  onSend: () => void
  showKeyboard: boolean
  onVoicePress: () => void
  onEmojiPress: () => void
  onMorePress: () => void
  onFocus?: () => void
  onBlur?: () => void
}

const ChatComposer = forwardRef<TextInput, Props>(function ChatComposer(
  {
    value,
    onChangeText,
    onSend,
    showKeyboard,
    onVoicePress,
    onEmojiPress,
    onMorePress,
    onFocus,
    onBlur,
  },
  ref
) {
  const insets = useSafeAreaInsets()
  const [expanded, setExpanded] = useState(false)
  const [showOverlayEmoji, setShowOverlayEmoji] = useState(false)
  const [listening, setListening] = useState(false)
  const [innerWidth, setInnerWidth] = useState(0)
  const [measuredHeight, setMeasuredHeight] = useState(LINE_HEIGHT)
  const overlayInputRef = useRef<TextInput>(null)
  const valueRef = useRef(value)
  const baseTextRef = useRef(value)
  const onChangeTextRef = useRef(onChangeText)
  const listeningRef = useRef(false)
  valueRef.current = value
  onChangeTextRef.current = onChangeText

  const showExpand = measuredHeight > TWO_LINE_HEIGHT + 1
  const contentLines = value ? measuredHeight : LINE_HEIGHT
  const visibleHeight = Math.min(
    MAX_BOX_HEIGHT,
    Math.max(MIN_BOX_HEIGHT, contentLines + INPUT_PAD_Y * 2)
  )

  const stopListening = useCallback(() => {
    const wasListening = listeningRef.current
    listeningRef.current = false
    setListening(false)
    if (!wasListening) return
    try {
      ExpoSpeechRecognitionModule.stop()
    } catch {
      // native module may be missing until the next rebuild
    }
  }, [])

  useEffect(() => {
    if (!value) {
      setMeasuredHeight(LINE_HEIGHT)
      setExpanded(false)
      setShowOverlayEmoji(false)
      stopListening()
    }
  }, [value, stopListening])

  useSpeechRecognitionEvent('result', event => {
    const transcript = event.results?.[0]?.transcript ?? ''
    if (!transcript) return
    onChangeTextRef.current(`${baseTextRef.current}${transcript}`)
    if (event.isFinal) {
      baseTextRef.current = `${baseTextRef.current}${transcript}`
    }
  })
  useSpeechRecognitionEvent('end', () => {
    listeningRef.current = false
    setListening(false)
  })
  useSpeechRecognitionEvent('error', () => {
    listeningRef.current = false
    setListening(false)
  })

  const closeExpand = () => {
    stopListening()
    setShowOverlayEmoji(false)
    setExpanded(false)
  }

  const insertEmoji = (emoji: string) => {
    onChangeText(`${valueRef.current}${emoji}`)
  }

  const toggleOverlayEmoji = () => {
    stopListening()
    if (showOverlayEmoji) {
      setShowOverlayEmoji(false)
      overlayInputRef.current?.focus()
      return
    }
    Keyboard.dismiss()
    setShowOverlayEmoji(true)
  }

  const toggleVoiceInput = async () => {
    setShowOverlayEmoji(false)
    Keyboard.dismiss()
    if (listening) {
      stopListening()
      return
    }
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync()
      if (!permission.granted) {
        Toast.show({ type: 'error', text2: '请允许麦克风和语音识别权限' })
        return
      }
      baseTextRef.current = valueRef.current
      listeningRef.current = true
      setListening(true)
      ExpoSpeechRecognitionModule.start({
        lang: 'zh-CN',
        interimResults: true,
        continuous: true,
        addsPunctuation: true,
      })
    } catch {
      listeningRef.current = false
      setListening(false)
      Toast.show({ type: 'error', text2: '语音输入需要重新编译应用后才能使用' })
    }
  }

  useEffect(() => {
    return () => stopListening()
  }, [stopListening])

  return (
    <>
      <View className="flex-row items-end bg-[#f5f5f5] rounded-xl">
        <View className="items-center justify-end">
          {showExpand && showKeyboard ? (
            <TouchableOpacity onPress={() => setExpanded(true)} hitSlop={8} className="pt-1">
              <Icons.Ionicons name="expand-outline" size={18} color="#8C8C8C" />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity className="p-2" onPress={onVoicePress}>
            <Image
              source={
                showKeyboard
                  ? require('@/assets/images/icon-keyboard.png')
                  : require('@/assets/images/icon-voice.png')
              }
              style={{ width: 24, height: 24 }}
            />
          </TouchableOpacity>
        </View>

        {showKeyboard ? (
          <View className="flex-1 mx-2 my-1 bg-gray-100 rounded-2xl flex-row items-center">
            {innerWidth > 0 ? (
              <Text
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  opacity: 0,
                  width: innerWidth,
                  fontSize: 16,
                  lineHeight: LINE_HEIGHT,
                }}
                onLayout={event => {
                  const next = Math.ceil(event.nativeEvent.layout.height)
                  if (next < LINE_HEIGHT || next > LINE_HEIGHT * 8) return
                  setMeasuredHeight(prev => (prev === next ? prev : next))
                }}
              >
                {value || ' '}
              </Text>
            ) : null}

            <TextInput
              ref={ref}
              placeholder="发消息..."
              placeholderTextColor="#9CA3AF"
              value={value}
              onChangeText={onChangeText}
              multiline
              maxLength={500}
              returnKeyType="send"
              blurOnSubmit
              onSubmitEditing={onSend}
              textAlignVertical={visibleHeight > MIN_BOX_HEIGHT + 1 ? 'top' : 'center'}
              scrollEnabled={showExpand}
              onLayout={event => {
                const next = Math.floor(event.nativeEvent.layout.width) - INPUT_PAD_X * 2
                if (next > 0) {
                  setInnerWidth(prev => (prev === next ? prev : next))
                }
              }}
              onFocus={onFocus}
              onBlur={onBlur}
              style={{
                width: '100%',
                height: visibleHeight,
                maxHeight: MAX_BOX_HEIGHT,
                fontSize: 16,
                lineHeight: LINE_HEIGHT,
                paddingTop: INPUT_PAD_Y,
                paddingBottom: INPUT_PAD_Y,
                paddingHorizontal: INPUT_PAD_X,
                margin: 0,
                ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
              }}
            />
          </View>
        ) : (
          <TouchableOpacity
            className="flex-1 mx-2 px-4 py-3 bg-gray-100 rounded-full items-center justify-center"
            onPressIn={() => console.log('开始录音')}
            onPressOut={() => console.log('结束录音')}
          >
            <Text className="text-gray-600 text-base font-medium">按住 说话</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity className="p-2" onPress={onEmojiPress}>
          <Image
            source={require('@/assets/images/icon-smiling.png')}
            style={{ width: 24, height: 24 }}
          />
        </TouchableOpacity>

        <TouchableOpacity className="p-2" onPress={onMorePress}>
          <Image
            source={require('@/assets/images/icon-add.png')}
            style={{ width: 24, height: 24 }}
          />
        </TouchableOpacity>
      </View>

      <Modal
        visible={expanded}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={closeExpand}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, backgroundColor: '#fff', paddingTop: insets.top }}
        >
          <TouchableOpacity
            onPress={closeExpand}
            hitSlop={12}
            style={{ paddingHorizontal: 16, paddingVertical: 10, alignSelf: 'flex-start' }}
          >
            <Icons.Ionicons name="chevron-down" size={28} color="#333" />
          </TouchableOpacity>

          <TextInput
            ref={overlayInputRef}
            value={value}
            onChangeText={onChangeText}
            multiline
            autoFocus
            maxLength={500}
            textAlignVertical="top"
            placeholder="发消息..."
            placeholderTextColor="#9CA3AF"
            onFocus={() => {
              setShowOverlayEmoji(false)
              stopListening()
            }}
            style={{
              flex: 1,
              fontSize: 17,
              lineHeight: 26,
              paddingHorizontal: 20,
              paddingTop: 8,
              color: '#111',
            }}
          />

          {listening ? (
            <Text style={{ textAlign: 'center', color: '#1677FF', fontSize: 13, paddingBottom: 6 }}>
              正在听，请说话…
            </Text>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'flex-end',
              alignItems: 'center',
              paddingHorizontal: 18,
              paddingBottom: showOverlayEmoji ? 8 : Math.max(insets.bottom, 12),
              paddingTop: 8,
              gap: 18,
            }}
          >
            <TouchableOpacity onPress={toggleVoiceInput} hitSlop={10}>
              <Icons.Ionicons
                name={listening ? 'mic' : 'mic-outline'}
                size={26}
                color={listening ? '#1677FF' : '#666'}
              />
            </TouchableOpacity>
            <TouchableOpacity onPress={toggleOverlayEmoji} hitSlop={10}>
              <Icons.Ionicons
                name={showOverlayEmoji ? 'keypad-outline' : 'happy-outline'}
                size={26}
                color="#666"
              />
            </TouchableOpacity>
          </View>

          {showOverlayEmoji ? (
            <View style={{ maxHeight: 220, paddingBottom: Math.max(insets.bottom, 8) }}>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingHorizontal: 8 }}
              >
                <View className="flex-row flex-wrap">
                  {emojis.map((emoji, index) => (
                    <TouchableOpacity
                      key={`${emoji}-${index}`}
                      onPress={() => insertEmoji(emoji)}
                      style={{
                        width: '12.5%',
                        aspectRatio: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text className="text-2xl">{emoji}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    </>
  )
})

export default ChatComposer
