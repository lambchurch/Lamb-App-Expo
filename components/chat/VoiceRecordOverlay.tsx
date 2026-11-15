import { useFocusEffect } from 'expo-router'
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition'
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, Ellipse, LinearGradient, Stop } from 'react-native-svg'
import Toast from 'react-native-toast-message'

import { startVoiceCapture, stopVoiceCapture } from '@/components/chat/voiceRecorder'
import Icons from '@/components/common/Icons'
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight'

const GREEN = '#62E56C'
const RED = '#FF5252'
const HINT = '#FFFFFF'

export type VoiceZone = 'send' | 'cancel' | 'text'
export type VoiceSendPayload = { uri: string; duration: number }

type Phase = 'idle' | 'recording' | 'short' | 'edit'
type Frame = { x: number; y: number; width: number; height: number }

type OverlaySnap = {
  phase: Phase
  zone: VoiceZone
  volume: number
  transcript: string
  voiceUri: string | null
  voiceDuration: number
}

const idleOverlay: OverlaySnap = {
  phase: 'idle',
  zone: 'send',
  volume: 0,
  transcript: '',
  voiceUri: null,
  voiceDuration: 0,
}

type EditBridge = {
  sendText: (text: string) => void
  sendVoice: (voice: VoiceSendPayload) => void
}

let editBridge: EditBridge | null = null

/** 按住说话进行中时，输入框的语音识别监听不要改草稿 */
export const voiceHoldGate = { active: false }

const voiceHitFrames: { cancel: Frame | null; text: Frame | null } = {
  cancel: null,
  text: null,
}
let screenBox = { width: 0, height: 0 }

let overlayState: OverlaySnap = { ...idleOverlay }
const overlayListeners = new Set<() => void>()

function updateVoiceOverlay(patch: Partial<OverlaySnap>) {
  if (
    patch.volume != null &&
    patch.phase == null &&
    patch.zone == null &&
    Math.abs(patch.volume - overlayState.volume) < 0.05
  ) {
    return
  }
  overlayState = { ...overlayState, ...patch }
  overlayListeners.forEach(listener => listener())
}

function hitFrame(frame: Frame, x: number, y: number) {
  const padX = 20
  const padY = 36
  return (
    x >= frame.x - padX &&
    x <= frame.x + frame.width + padX &&
    y >= frame.y - padY &&
    y <= frame.y + frame.height + padY + 28
  )
}

function zoneAt(x: number, y: number): VoiceZone {
  const { cancel, text } = voiceHitFrames
  if (cancel && hitFrame(cancel, x, y)) return 'cancel'
  if (text && hitFrame(text, x, y)) return 'text'
  if (!cancel && !text && screenBox.height && y > screenBox.height - 250) {
    if (x < screenBox.width * 0.4) return 'cancel'
    if (x > screenBox.width * 0.56) return 'text'
  }
  return 'send'
}

export function VoiceOverlayHost() {
  const [snap, setSnap] = useState<OverlaySnap>(overlayState)

  useEffect(() => {
    const listener = () => setSnap({ ...overlayState })
    overlayListeners.add(listener)
    return () => {
      overlayListeners.delete(listener)
    }
  }, [])

  if (snap.phase === 'idle') return null

  return (
    <View
      pointerEvents={snap.phase === 'edit' ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFill, styles.host]}
    >
      <VoiceRecordOverlay
        phase={snap.phase}
        zone={snap.zone}
        volume={snap.volume}
        transcript={snap.transcript}
        voiceUri={snap.voiceUri}
        voiceDuration={snap.voiceDuration}
      />
    </View>
  )
}

export function useVoiceHold({
  onSendVoice,
  onSendText,
  onHoldingChange,
}: {
  onSendVoice?: (voice: VoiceSendPayload) => void
  onSendText?: (text: string) => void
  onHoldingChange?: (holding: boolean) => void
}) {
  const onSendVoiceRef = useRef(onSendVoice)
  const onSendTextRef = useRef(onSendText)
  const onHoldingChangeRef = useRef(onHoldingChange)
  const holdingRef = useRef(false)
  const zoneRef = useRef<VoiceZone>('send')
  const sessionRef = useRef(0)
  const startedAtRef = useRef(0)
  const startedModuleRef = useRef(false)
  const transcriptRef = useRef('')
  const ignoreEndUntilRef = useRef(0)
  const waiterRef = useRef<(() => void) | null>(null)
  const shortTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [holding, setHolding] = useState(false)

  onSendVoiceRef.current = onSendVoice
  onSendTextRef.current = onSendText
  onHoldingChangeRef.current = onHoldingChange

  const setHold = (active: boolean) => {
    holdingRef.current = active
    setHolding(active)
    onHoldingChangeRef.current?.(active)
  }
  const bridgeRef = useRef<EditBridge>({
    sendText: text => onSendTextRef.current?.(text),
    sendVoice: voice => onSendVoiceRef.current?.(voice),
  })
  const focusedRef = useRef(false)
  if (focusedRef.current) editBridge = bridgeRef.current

  const hide = () => {
    voiceHoldGate.active = false
    setHold(false)
    updateVoiceOverlay({ ...idleOverlay })
  }

  const releaseModule = (mode: 'stop' | 'abort') => {
    if (!startedModuleRef.current) {
      voiceHoldGate.active = false
      return Promise.resolve()
    }
    return new Promise<void>(resolve => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        waiterRef.current = null
        startedModuleRef.current = false
        voiceHoldGate.active = false
        resolve()
      }
      if (mode === 'abort') {
        ignoreEndUntilRef.current = Date.now() + 500
        waiterRef.current = null
        try {
          ExpoSpeechRecognitionModule.abort()
        } catch {
          finish()
          return
        }
        setTimeout(finish, 180)
        return
      }
      waiterRef.current = finish
      try {
        ExpoSpeechRecognitionModule.stop()
      } catch {
        finish()
        return
      }
      setTimeout(finish, 1200)
    })
  }

  useSpeechRecognitionEvent('result', event => {
    if (!voiceHoldGate.active) return
    const transcript = event.results?.[0]?.transcript ?? ''
    if (!transcript || transcript === transcriptRef.current) return
    transcriptRef.current = transcript
    updateVoiceOverlay({ transcript })
  })
  useSpeechRecognitionEvent('end', () => {
    if (Date.now() < ignoreEndUntilRef.current) return
    waiterRef.current?.()
  })
  useSpeechRecognitionEvent('error', () => {
    if (Date.now() < ignoreEndUntilRef.current) return
    waiterRef.current?.()
  })
  useSpeechRecognitionEvent('volumechange', event => {
    if (!holdingRef.current) return
    const level = Math.max(0, Math.min(1, (event.value + 0.5) / 8))
    updateVoiceOverlay({ volume: level })
  })

  const begin = async () => {
    if (shortTimerRef.current) {
      clearTimeout(shortTimerRef.current)
      shortTimerRef.current = null
    }
    const session = ++sessionRef.current
    setHold(true)
    voiceHoldGate.active = true
    zoneRef.current = 'send'
    startedAtRef.current = Date.now()
    startedModuleRef.current = false
    transcriptRef.current = ''
    updateVoiceOverlay({ ...idleOverlay, phase: 'recording', volume: 0.15 })

    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync()
      if (session !== sessionRef.current || !holdingRef.current) return
      if (!permission.granted) {
        hide()
        Toast.show({ type: 'error', text2: '请允许麦克风和语音识别权限' })
        return
      }
      try {
        await startVoiceCapture()
      } catch (error) {
        if (session !== sessionRef.current) return
        hide()
        Toast.show({
          type: 'error',
          text2:
            error instanceof Error && error.message === 'permission'
              ? '请允许麦克风权限'
              : '无法开始录音，请重新编译应用后再试',
        })
        return
      }
      if (session !== sessionRef.current || !holdingRef.current) {
        await stopVoiceCapture()
        return
      }
      ExpoSpeechRecognitionModule.start({
        lang: 'zh-CN',
        interimResults: true,
        continuous: Platform.OS !== 'android',
        addsPunctuation: true,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 90 },
      })
      if (session !== sessionRef.current || !holdingRef.current) {
        try {
          ExpoSpeechRecognitionModule.abort()
        } catch {
          // already released
        }
        await stopVoiceCapture()
        return
      }
      startedModuleRef.current = true
    } catch {
      await stopVoiceCapture()
      if (session !== sessionRef.current) return
      hide()
      Toast.show({ type: 'error', text2: '语音暂不可用，请重新编译应用后再试' })
    }
  }

  const move = (x: number, y: number) => {
    if (!holdingRef.current) return
    const next = zoneAt(x, y)
    if (next === zoneRef.current) return
    zoneRef.current = next
    updateVoiceOverlay({ zone: next })
  }

  const end = async (terminated = false) => {
    if (!holdingRef.current) return
    const session = sessionRef.current
    const zone = terminated ? 'cancel' : zoneRef.current
    const elapsed = Date.now() - startedAtRef.current
    setHold(false)
    const capturedUri = await stopVoiceCapture()

    if (zone === 'cancel') {
      await releaseModule('abort')
      if (session === sessionRef.current) hide()
      return
    }

    if (zone === 'send' && elapsed < 1000) {
      await releaseModule('abort')
      if (session !== sessionRef.current) return
      voiceHoldGate.active = false
      updateVoiceOverlay({ phase: 'short', zone: 'send', volume: 0 })
      shortTimerRef.current = setTimeout(() => {
        if (session === sessionRef.current) hide()
      }, 900)
      return
    }

    if (zone !== 'text') {
      updateVoiceOverlay({ phase: 'idle', zone: 'send', volume: 0 })
    }
    await releaseModule('stop')
    if (session !== sessionRef.current) return

    if (zone === 'text') {
      const text = transcriptRef.current.trim()
      const uri = capturedUri
      const duration = Math.max(1, Math.round(elapsed / 1000))
      if (!text && !uri) {
        Toast.show({ type: 'info', text2: '未识别到文字' })
        updateVoiceOverlay({ ...idleOverlay })
        return
      }
      updateVoiceOverlay({
        phase: 'edit',
        zone: 'text',
        volume: 0,
        transcript: text,
        voiceUri: uri,
        voiceDuration: duration,
      })
      return
    }

    const uri = capturedUri
    if (!uri) {
      Toast.show({ type: 'error', text2: '录音失败' })
      return
    }
    const duration = Math.max(1, Math.round(elapsed / 1000))
    onSendVoiceRef.current?.({ uri, duration })
  }

  const dismissRef = useRef(() => {})
  dismissRef.current = () => {
    if (shortTimerRef.current) {
      clearTimeout(shortTimerRef.current)
      shortTimerRef.current = null
    }
    const moduleRunning = startedModuleRef.current
    sessionRef.current += 1
    voiceHoldGate.active = false
    setHold(false)
    startedModuleRef.current = false
    if (moduleRunning) {
      try {
        ExpoSpeechRecognitionModule.abort()
      } catch {
        // module already stopped
      }
    }
    void stopVoiceCapture()
    updateVoiceOverlay({ ...idleOverlay })
    if (editBridge === bridgeRef.current) editBridge = null
  }

  useEffect(() => {
    return () => {
      dismissRef.current()
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true
      editBridge = bridgeRef.current
      return () => {
        focusedRef.current = false
        dismissRef.current()
      }
    }, [])
  )

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        begin()
      },
      onPanResponderMove: event => {
        move(event.nativeEvent.pageX, event.nativeEvent.pageY)
      },
      onPanResponderRelease: () => {
        end(false)
      },
      onPanResponderTerminate: () => {
        end(true)
      },
    })
  ).current

  return { panHandlers: panResponder.panHandlers, holding }
}

function VoiceRecordOverlay({
  phase,
  zone,
  volume,
  transcript,
  voiceUri,
  voiceDuration,
}: {
  phase: Phase
  zone: VoiceZone
  volume: number
  transcript: string
  voiceUri: string | null
  voiceDuration: number
}) {
  const insets = useSafeAreaInsets()
  const cancelRef = useRef<View>(null)
  const textRef = useRef<View>(null)

  const measure = (key: 'cancel' | 'text', ref: RefObject<View | null>) => {
    ref.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) voiceHitFrames[key] = { x, y, width, height }
    })
  }

  useEffect(() => {
    return () => {
      voiceHitFrames.cancel = null
      voiceHitFrames.text = null
    }
  }, [])

  return (
    <View
      style={styles.mask}
      onLayout={event => {
        screenBox = {
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        }
      }}
    >
      {phase === 'edit' ? (
        <VoiceTextEditor
          initialText={transcript}
          voiceUri={voiceUri}
          voiceDuration={voiceDuration}
        />
      ) : phase === 'short' ? (
        <View style={styles.shortCard}>
          <View style={styles.shortIcon}>
            <Text style={styles.shortBang}>!</Text>
          </View>
          <Text style={styles.shortText}>说话时间太短</Text>
        </View>
      ) : (
        <>
          <BubbleBlock zone={zone} volume={volume} transcript={transcript} />
          <View style={[styles.bottom, { height: 206 + insets.bottom }]}>
            <RecordArc height={206 + insets.bottom} />
            <View style={styles.actions}>
              <View
                ref={cancelRef}
                collapsable={false}
                onLayout={() => {
                  requestAnimationFrame(() => measure('cancel', cancelRef))
                }}
                style={[styles.actionBtn, zone === 'cancel' && styles.actionBtnOn]}
              >
                <Text style={[styles.actionText, zone === 'cancel' && styles.actionTextOn]}>
                  取消
                </Text>
              </View>
              <View
                ref={textRef}
                collapsable={false}
                onLayout={() => {
                  requestAnimationFrame(() => measure('text', textRef))
                }}
                style={[
                  styles.actionBtn,
                  styles.actionBtnWide,
                  zone === 'text' && styles.actionBtnOn,
                ]}
              >
                <Text style={[styles.actionText, zone === 'text' && styles.actionTextOn]}>
                  滑到这里 转文字
                </Text>
              </View>
            </View>
          </View>
        </>
      )}
    </View>
  )
}

function BubbleBlock({
  zone,
  volume,
  transcript,
}: {
  zone: VoiceZone
  volume: number
  transcript: string
}) {
  if (zone === 'cancel') {
    return (
      <View style={[styles.bubbleSlot, styles.bubbleLeft]}>
        <SpeechBubble color={RED} tail="center" width={132}>
          <Waveform color="#FFFFFF" volume={volume} compact />
        </SpeechBubble>
        <Text style={styles.hint}>松手 取消</Text>
      </View>
    )
  }
  if (zone === 'text') {
    return (
      <View style={[styles.bubbleSlot, styles.bubbleStretch]}>
        <SpeechBubble color={GREEN} tail="right" fill>
          <View style={styles.liveTextRow}>
            {transcript ? (
              <Text style={styles.liveText} numberOfLines={4}>
                {transcript}
              </Text>
            ) : null}
            <Caret />
          </View>
          <View style={styles.liveWave} pointerEvents="none">
            <Waveform color="#1C1C1C" volume={volume} mini />
          </View>
        </SpeechBubble>
        <Text style={[styles.hint, styles.hintRight]}>松手 编辑</Text>
      </View>
    )
  }
  return (
    <View style={[styles.bubbleSlot, styles.bubbleCenter]}>
      <SpeechBubble color={GREEN} tail="center" width={188}>
        <Waveform color="#1A1A1A" volume={volume} />
      </SpeechBubble>
      <Text style={styles.hint}>松手 发语音</Text>
    </View>
  )
}

function VoiceTextEditor({
  initialText,
  voiceUri,
  voiceDuration,
}: {
  initialText: string
  voiceUri: string | null
  voiceDuration: number
}) {
  const insets = useSafeAreaInsets()
  const { height: windowHeight } = useWindowDimensions()
  const { height: keyboardHeight } = useKeyboardHeight()
  const [draft, setDraft] = useState(initialText)
  const canSend = draft.trim().length > 0
  const keyboardLift = Math.min(keyboardHeight, Math.round(windowHeight * 0.42))
  const bottomPad = (keyboardLift > 0 ? keyboardLift : insets.bottom + 28) + 20

  const close = () => {
    updateVoiceOverlay({ ...idleOverlay })
  }

  const sendText = () => {
    const text = draft.trim()
    if (!text) return
    editBridge?.sendText(text)
    close()
  }

  const sendVoice = () => {
    if (!voiceUri) {
      Toast.show({ type: 'error', text2: '原语音不可用' })
      return
    }
    editBridge?.sendVoice({ uri: voiceUri, duration: voiceDuration })
    close()
  }

  return (
    <View style={[styles.editor, { height: windowHeight }]}>
      <Pressable onPress={close} hitSlop={12} style={[styles.editorClose, { top: insets.top + 8 }]}>
        <Icons.Ionicons name="close" size={28} color="#F2F2F2" />
      </Pressable>
      <View style={[styles.editorDock, { paddingBottom: bottomPad }]}>
        <View style={styles.editorBubbleWrap}>
          <View style={styles.editorBubble}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              autoFocus
              placeholder="编辑文字"
              placeholderTextColor="rgba(0,0,0,0.35)"
              style={styles.editorInput}
              textAlignVertical="top"
            />
          </View>
          <View style={[styles.tail, styles.tailRight, { borderTopColor: GREEN }]} />
        </View>
        <View style={styles.editorActions}>
          <Pressable style={styles.editorVoiceBtn} onPress={sendVoice}>
            <Text style={styles.editorVoiceText}>发送原语音</Text>
          </Pressable>
          <Pressable
            style={[styles.editorSendBtn, !canSend && styles.editorSendBtnOff]}
            onPress={sendText}
            disabled={!canSend}
          >
            <Text style={[styles.editorSendText, !canSend && styles.editorSendTextOff]}>发送</Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

function SpeechBubble({
  color,
  tail,
  width,
  fill,
  children,
}: {
  color: string
  tail: 'center' | 'right'
  width?: number
  fill?: boolean
  children: ReactNode
}) {
  return (
    <View
      style={[
        styles.bubbleWrap,
        tail === 'right' && styles.bubbleWrapRight,
        width ? { width } : null,
        fill && styles.bubbleFill,
      ]}
    >
      <View
        style={[
          styles.bubble,
          { backgroundColor: color },
          fill && styles.bubbleRow,
          fill && styles.bubbleFull,
        ]}
      >
        {children}
      </View>
      <View
        style={[
          styles.tail,
          {
            borderTopColor: color,
          },
          tail === 'right' && styles.tailRight,
        ]}
      />
    </View>
  )
}

function Waveform({
  color,
  volume,
  compact,
  mini,
}: {
  color: string
  volume: number
  compact?: boolean
  mini?: boolean
}) {
  const count = mini ? 12 : compact ? 14 : 24
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick(n => (n + 1) % 1000), 80)
    return () => clearInterval(id)
  }, [])

  return (
    <View style={[styles.wave, compact && styles.waveCompact, mini && styles.waveMini]}>
      {Array.from({ length: count }, (_, i) => {
        const wave = Math.abs(Math.sin(tick * 0.45 + i * 0.62))
        const shape = 0.4 + 0.6 * Math.sin((i / Math.max(count - 1, 1)) * Math.PI)
        const amp = mini ? 2 + volume * 5 : (compact ? 4 : 6) + volume * (compact ? 7 : 12)
        return (
          <View
            key={i}
            style={{
              width: mini ? 1.5 : 2,
              height: (mini ? 2 : 3) + amp * (0.35 + wave) * shape,
              borderRadius: 1,
              backgroundColor: color,
            }}
          />
        )
      })}
    </View>
  )
}

function Caret() {
  const [on, setOn] = useState(true)
  useEffect(() => {
    const id = setInterval(() => setOn(value => !value), 520)
    return () => clearInterval(id)
  }, [])
  return <View style={[styles.caret, { opacity: on ? 1 : 0.05 }]} />
}

function RecordArc({ height }: { height: number }) {
  const [width, setWidth] = useState(0)
  const rx = Math.max(width * 0.92, 1)
  const ry = 230
  const peak = 78
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="recordArc" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#E4E4E4" />
              <Stop offset="0.4" stopColor="#F0F0F0" />
              <Stop offset="1" stopColor="#F7F7F7" />
            </LinearGradient>
          </Defs>
          <Ellipse cx={width / 2} cy={peak + ry} rx={rx} ry={ry} fill="rgba(0,0,0,0.18)" />
          <Ellipse cx={width / 2} cy={peak + ry + 3} rx={rx} ry={ry} fill="url(#recordArc)" />
        </Svg>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  host: {
    zIndex: 40,
    elevation: 40,
  },
  mask: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.48)',
  },
  bubbleSlot: {
    position: 'absolute',
    top: '33%',
  },
  bubbleCenter: {
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  bubbleLeft: {
    left: 40,
    alignItems: 'center',
  },
  bubbleStretch: {
    left: 18,
    right: 18,
  },
  bubbleWrap: {
    alignItems: 'center',
  },
  bubbleWrapRight: {
    alignItems: 'flex-end',
  },
  bubbleFill: {
    alignSelf: 'stretch',
  },
  bubble: {
    minHeight: 78,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  bubbleRow: {
    width: '100%',
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    paddingHorizontal: 18,
    paddingRight: 16,
    minHeight: 72,
  },
  bubbleFull: {
    width: '100%',
  },
  tail: {
    marginTop: -1,
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  tailRight: {
    marginRight: 46,
  },
  hint: {
    marginTop: 12,
    color: HINT,
    fontSize: 16,
    fontWeight: '500',
    textAlign: 'center',
  },
  hintRight: {
    alignSelf: 'flex-end',
    marginRight: 22,
  },
  wave: {
    height: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  waveCompact: {
    height: 20,
    gap: 2,
  },
  waveMini: {
    height: 16,
    gap: 2,
  },
  caret: {
    width: 2.5,
    height: 24,
    borderRadius: 1,
    backgroundColor: '#17301C',
  },
  liveTextRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingRight: 64,
    minHeight: 28,
  },
  liveWave: {
    position: 'absolute',
    right: 14,
    bottom: 10,
  },
  liveText: {
    flexShrink: 1,
    color: '#111',
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '500',
  },
  editor: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  editorClose: {
    position: 'absolute',
    left: 16,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  editorDock: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 24,
  },
  editorBubbleWrap: {
    alignSelf: 'stretch',
    alignItems: 'flex-end',
  },
  editorBubble: {
    width: '100%',
    minHeight: 72,
    borderRadius: 14,
    backgroundColor: GREEN,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  editorInput: {
    minHeight: 28,
    maxHeight: 140,
    padding: 0,
    margin: 0,
    color: '#111',
    fontSize: 20,
    lineHeight: 28,
  },
  editorActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 48,
  },
  editorVoiceBtn: {
    minWidth: 132,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: '#6A6A6A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorVoiceText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  editorSendBtn: {
    minWidth: 108,
    height: 44,
    paddingHorizontal: 28,
    borderRadius: 22,
    backgroundColor: '#F4F4F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorSendBtnOff: {
    backgroundColor: '#8A8A8A',
  },
  editorSendText: {
    color: '#111',
    fontSize: 16,
    fontWeight: '600',
  },
  editorSendTextOff: {
    color: '#E8E8E8',
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  actions: {
    position: 'absolute',
    left: 22,
    right: 22,
    top: -48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionBtn: {
    minWidth: 112,
    height: 56,
    paddingHorizontal: 26,
    borderRadius: 28,
    backgroundColor: '#5E5E5E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnWide: {
    paddingHorizontal: 18,
    minWidth: 0,
    maxWidth: '62%',
    flexShrink: 1,
  },
  actionBtnOn: {
    backgroundColor: '#C8C8C8',
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  actionTextOn: {
    color: '#3A3A3A',
  },
  shortCard: {
    position: 'absolute',
    top: '36%',
    alignSelf: 'center',
    width: 148,
    paddingVertical: 22,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(48,48,48,0.94)',
    alignItems: 'center',
  },
  shortIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  shortBang: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 30,
  },
  shortText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
})
