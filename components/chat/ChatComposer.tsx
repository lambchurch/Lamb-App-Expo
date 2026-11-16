import * as Clipboard from 'expo-clipboard'
import { useFocusEffect } from 'expo-router'
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition'
import { forwardRef, useCallback, useEffect, useRef, useState } from 'react'
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  NativeEventEmitter,
  NativeModules,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Toast from 'react-native-toast-message'

import EmojiPanel from '@/components/chat/EmojiPanel'
import {
  useVoiceHold,
  voiceHoldGate,
  type VoiceSendPayload,
} from '@/components/chat/VoiceRecordOverlay'
import Icons from '@/components/common/Icons'
import {
  ClipboardDraftImage,
  clipboardDraftFromPayload,
  readClipboardImageNow,
} from '@/utils/clipboardImage'

const LINE_HEIGHT = 22
const TWO_LINE_HEIGHT = LINE_HEIGHT * 2
const INPUT_PAD_Y = Platform.OS === 'android' ? 0 : 4
const MIN_BOX_HEIGHT = LINE_HEIGHT + (Platform.OS === 'android' ? 10 : INPUT_PAD_Y * 2)
const MAX_BOX_HEIGHT = TWO_LINE_HEIGHT + (Platform.OS === 'android' ? 4 : INPUT_PAD_Y * 2)
const INPUT_PAD_X = 12

function previewBox(width: number, height: number) {
  const maxW = 240
  const maxH = 160
  if (!width || !height) return { width: 200, height: 140 }
  const ratio = Math.min(maxW / width, maxH / height, 1)
  return {
    width: Math.max(72, Math.round(width * ratio)),
    height: Math.max(72, Math.round(height * ratio)),
  }
}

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
  onSendPastedImage?: (image: ClipboardDraftImage) => void
  onSendVoice?: (voice: VoiceSendPayload) => void
  onSendText?: (text: string) => void
  onHoldingChange?: (holding: boolean) => void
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
    onSendPastedImage,
    onSendVoice,
    onSendText,
    onHoldingChange,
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
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pasteMenu, setPasteMenu] = useState(false)
  const [confirmImage, setConfirmImage] = useState<ClipboardDraftImage | null>(null)
  const valueRef = useRef(value)
  const baseTextRef = useRef(value)
  const onChangeTextRef = useRef(onChangeText)
  const listeningRef = useRef(false)
  valueRef.current = value
  onChangeTextRef.current = onChangeText

  const textHeight = value
    ? Math.max(measuredHeight, value.split('\n').length * LINE_HEIGHT)
    : LINE_HEIGHT
  const showExpand = textHeight > TWO_LINE_HEIGHT + 1
  const contentLines = textHeight
  const visibleHeight = Math.min(
    MAX_BOX_HEIGHT,
    Math.max(MIN_BOX_HEIGHT, contentLines + INPUT_PAD_Y * 2)
  )

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
  }

  const systemPasteMenu = !!NativeModules.ChatImagePasteMenu

  const beginLongPress = () => {
    if (systemPasteMenu) return
    clearLongPress()
    longPressTimer.current = setTimeout(async () => {
      try {
        const hasImage = await Clipboard.hasImageAsync()
        if (hasImage) setPasteMenu(true)
      } catch {
        setPasteMenu(false)
      }
    }, 450)
  }

  const pasteImage = async (
    payload?: { data?: string; width?: number; height?: number } | null
  ) => {
    setPasteMenu(false)
    const image = payload ? await clipboardDraftFromPayload(payload) : await readClipboardImageNow()
    if (!image) {
      Toast.show({ type: 'error', text2: '剪贴板里没有图片' })
      return
    }
    setConfirmImage(image)
  }
  const pasteImageRef = useRef(pasteImage)
  pasteImageRef.current = pasteImage

  useFocusEffect(
    useCallback(() => {
      const native = NativeModules.ChatImagePasteMenu
      if (!native) return undefined
      if (typeof native.attach === 'function') native.attach()
      const emitter = new NativeEventEmitter(native)
      const subscription = emitter.addListener(
        'chatImagePaste',
        (payload?: { data?: string; width?: number; height?: number } | null) => {
          pasteImageRef.current(payload ?? {})
        }
      )
      return () => subscription.remove()
    }, [])
  )

  const sendConfirmedImage = () => {
    if (!confirmImage) return
    const image = confirmImage
    setConfirmImage(null)
    onSendPastedImage?.(image)
  }

  const { panHandlers: voicePanHandlers, holding: holdingVoice } = useVoiceHold({
    onSendVoice,
    onSendText,
    onHoldingChange,
  })

  const stopListening = useCallback(() => {
    if (voiceHoldGate.active) return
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
    if (voiceHoldGate.active) return
    const transcript = event.results?.[0]?.transcript ?? ''
    if (!transcript) return
    onChangeTextRef.current(`${baseTextRef.current}${transcript}`)
    if (event.isFinal) {
      baseTextRef.current = `${baseTextRef.current}${transcript}`
    }
  })
  useSpeechRecognitionEvent('end', () => {
    if (voiceHoldGate.active) return
    listeningRef.current = false
    setListening(false)
  })
  useSpeechRecognitionEvent('error', () => {
    if (voiceHoldGate.active) return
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
    return () => {
      stopListening()
      clearLongPress()
    }
  }, [stopListening])

  const preview = confirmImage
    ? previewBox(confirmImage.width, confirmImage.height)
    : { width: 200, height: 140 }
  const canSend = showKeyboard && value.trim().length > 0

  return (
    <View>
      {pasteMenu ? (
        <View style={styles.pasteMenuWrap}>
          <TouchableOpacity style={styles.pasteMenu} onPress={pasteImage} activeOpacity={0.8}>
            <Text style={styles.pasteMenuText}>粘贴</Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
                  if (next < LINE_HEIGHT) return
                  const capped = Math.min(next, LINE_HEIGHT * 40)
                  setMeasuredHeight(prev => (prev === capped ? prev : capped))
                }}
              >
                {value || ' '}
              </Text>
            ) : null}

            <TextInput
              ref={ref}
              nativeID="chat-composer"
              testID="chat-composer"
              placeholder="发消息..."
              placeholderTextColor="#9CA3AF"
              value={value}
              onChangeText={onChangeText}
              multiline
              maxLength={500}
              returnKeyType="send"
              submitBehavior="submit"
              onSubmitEditing={onSend}
              textAlignVertical={visibleHeight > MIN_BOX_HEIGHT + 1 ? 'top' : 'center'}
              scrollEnabled={showExpand}
              onLayout={event => {
                const next = Math.floor(event.nativeEvent.layout.width) - INPUT_PAD_X * 2
                if (next > 0) {
                  setInnerWidth(prev => (prev === next ? prev : next))
                }
              }}
              onPressIn={beginLongPress}
              onPressOut={clearLongPress}
              onFocus={() => {
                setPasteMenu(false)
                onFocus?.()
              }}
              onBlur={() => {
                setPasteMenu(false)
                onBlur?.()
              }}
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
          <View
            className="flex-1 mx-2 px-4 py-3 bg-gray-100 rounded-full items-center justify-center"
            style={holdingVoice ? styles.voiceHolding : undefined}
            {...voicePanHandlers}
          >
            <Text className="text-gray-600 text-base font-medium">按住 说话</Text>
          </View>
        )}

        <TouchableOpacity className="p-2" onPress={onEmojiPress}>
          <Image
            source={require('@/assets/images/icon-smiling.png')}
            style={{ width: 24, height: 24 }}
          />
        </TouchableOpacity>

        {canSend ? (
          <TouchableOpacity
            onPress={onSend}
            activeOpacity={0.8}
            hitSlop={6}
            style={styles.miniSendHit}
          >
            <View style={styles.miniSend}>
              <Text style={styles.miniSendText}>发送</Text>
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity className="p-2" onPress={onMorePress}>
            <Image
              source={require('@/assets/images/icon-add.png')}
              style={{ width: 24, height: 24 }}
            />
          </TouchableOpacity>
        )}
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
            nativeID="chat-composer"
            testID="chat-composer"
            value={value}
            onChangeText={onChangeText}
            multiline
            autoFocus
            maxLength={500}
            textAlignVertical="top"
            placeholder="发消息..."
            placeholderTextColor="#9CA3AF"
            onPressIn={beginLongPress}
            onPressOut={clearLongPress}
            onFocus={() => {
              setPasteMenu(false)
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
            <EmojiPanel
              style={{ height: 220, paddingBottom: Math.max(insets.bottom, 8) }}
              keyboardShouldPersistTaps="handled"
              onSelect={insertEmoji}
            />
          ) : null}
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={confirmImage != null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmImage(null)}
      >
        <Pressable style={styles.mask} onPress={() => setConfirmImage(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>发送到当前聊天</Text>
            {confirmImage ? (
              <Image
                source={{ uri: confirmImage.uri }}
                style={[styles.preview, preview]}
                resizeMode="contain"
              />
            ) : null}
            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setConfirmImage(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sendBtn}
                onPress={sendConfirmedImage}
                activeOpacity={0.8}
              >
                <Text style={styles.sendText}>发送</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
})

const styles = StyleSheet.create({
  voiceHolding: {
    backgroundColor: '#E1E1E1',
  },
  miniSendHit: {
    paddingLeft: 4,
    paddingRight: 6,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  miniSend: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: '#07C160',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniSendText: {
    fontSize: 14,
    lineHeight: 18,
    color: '#fff',
    fontWeight: '600',
  },
  pasteMenuWrap: {
    position: 'absolute',
    left: 52,
    top: -46,
    zIndex: 20,
  },
  pasteMenu: {
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  pasteMenuText: {
    fontSize: 16,
    color: '#111',
  },
  mask: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 28,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#111',
    marginBottom: 18,
  },
  preview: {
    alignSelf: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    marginBottom: 22,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 16,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 8,
    backgroundColor: '#F2F2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 17,
    color: '#111',
  },
  sendBtn: {
    flex: 1,
    height: 46,
    borderRadius: 8,
    backgroundColor: '#07C160',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: {
    fontSize: 17,
    color: '#fff',
    fontWeight: '600',
  },
})

export default ChatComposer
