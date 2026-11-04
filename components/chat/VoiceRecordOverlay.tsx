import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { PanResponder, StyleSheet, Text, Vibration, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, Ellipse, LinearGradient, Stop } from 'react-native-svg'
import Toast from 'react-native-toast-message'

const GREEN = '#62E56C'
const RED = '#FF5252'
const HINT = '#FFFFFF'

export type VoiceZone = 'send' | 'cancel' | 'text'
export type VoiceSendPayload = { uri: string; duration: number }

type Phase = 'idle' | 'recording' | 'short'
type Frame = { x: number; y: number; width: number; height: number }

type OverlaySnap = {
  phase: Phase
  zone: VoiceZone
  volume: number
}

/** 按住说话进行中时，输入框的语音识别监听不要改草稿 */
export const voiceHoldGate = { active: false }

const voiceHitFrames: { cancel: Frame | null; text: Frame | null } = {
  cancel: null,
  text: null,
}
let screenBox = { width: 0, height: 0 }

let overlayState: OverlaySnap = { phase: 'idle', zone: 'send', volume: 0 }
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
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.host]}>
      <VoiceRecordOverlay phase={snap.phase} zone={snap.zone} volume={snap.volume} />
    </View>
  )
}

export function useVoiceHold({
  onSendVoice,
  onVoiceText,
}: {
  onSendVoice?: (voice: VoiceSendPayload) => void
  onVoiceText?: (text: string) => void
}) {
  const onSendVoiceRef = useRef(onSendVoice)
  const onVoiceTextRef = useRef(onVoiceText)
  const holdingRef = useRef(false)
  const zoneRef = useRef<VoiceZone>('send')
  const sessionRef = useRef(0)
  const startedAtRef = useRef(0)
  const startedModuleRef = useRef(false)
  const transcriptRef = useRef('')
  const fileRef = useRef<string | null>(null)
  const ignoreEndUntilRef = useRef(0)
  const waiterRef = useRef<(() => void) | null>(null)
  const shortTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [holding, setHolding] = useState(false)

  onSendVoiceRef.current = onSendVoice
  onVoiceTextRef.current = onVoiceText

  const hide = () => {
    voiceHoldGate.active = false
    holdingRef.current = false
    setHolding(false)
    updateVoiceOverlay({ phase: 'idle', zone: 'send', volume: 0 })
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
    if (transcript) transcriptRef.current = transcript
  })
  useSpeechRecognitionEvent('audioend', event => {
    if (event.uri) fileRef.current = event.uri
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
    holdingRef.current = true
    setHolding(true)
    voiceHoldGate.active = true
    zoneRef.current = 'send'
    startedAtRef.current = Date.now()
    startedModuleRef.current = false
    transcriptRef.current = ''
    fileRef.current = null
    updateVoiceOverlay({ phase: 'recording', zone: 'send', volume: 0.15 })
    try {
      Vibration.vibrate(12)
    } catch {
      // 部分机型没有振动器
    }

    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync()
      if (session !== sessionRef.current || !holdingRef.current) return
      if (!permission.granted) {
        hide()
        Toast.show({ type: 'error', text2: '请允许麦克风和语音识别权限' })
        return
      }
      ExpoSpeechRecognitionModule.start({
        lang: 'zh-CN',
        interimResults: true,
        continuous: true,
        addsPunctuation: true,
        recordingOptions: { persist: true },
        volumeChangeEventOptions: { enabled: true, intervalMillis: 90 },
      })
      if (session !== sessionRef.current || !holdingRef.current) {
        try {
          ExpoSpeechRecognitionModule.abort()
        } catch {
          // already released
        }
        return
      }
      startedModuleRef.current = true
    } catch {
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
    holdingRef.current = false
    setHolding(false)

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

    updateVoiceOverlay({ phase: 'idle', zone: 'send', volume: 0 })
    await releaseModule('stop')
    if (session !== sessionRef.current) return

    if (zone === 'text') {
      const text = transcriptRef.current.trim()
      if (!text) {
        Toast.show({ type: 'info', text2: '未识别到文字' })
        return
      }
      onVoiceTextRef.current?.(text)
      return
    }

    const uri = fileRef.current
    if (!uri) {
      Toast.show({ type: 'error', text2: '录音失败' })
      return
    }
    const duration = Math.max(1, Math.round(elapsed / 1000))
    onSendVoiceRef.current?.({ uri, duration })
  }

  useEffect(() => {
    return () => {
      if (shortTimerRef.current) clearTimeout(shortTimerRef.current)
      if (!voiceHoldGate.active && !startedModuleRef.current) return
      voiceHoldGate.active = false
      try {
        ExpoSpeechRecognitionModule.abort()
      } catch {
        // module already stopped
      }
      updateVoiceOverlay({ phase: 'idle', zone: 'send', volume: 0 })
    }
  }, [])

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
}: {
  phase: Phase
  zone: VoiceZone
  volume: number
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
      {phase === 'short' ? (
        <View style={styles.shortCard}>
          <View style={styles.shortIcon}>
            <Text style={styles.shortBang}>!</Text>
          </View>
          <Text style={styles.shortText}>说话时间太短</Text>
        </View>
      ) : (
        <>
          <BubbleBlock zone={zone} volume={volume} />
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

function BubbleBlock({ zone, volume }: { zone: VoiceZone; volume: number }) {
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
          <Caret />
          <Waveform color="#1C1C1C" volume={volume} />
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
}: {
  color: string
  volume: number
  compact?: boolean
}) {
  const count = compact ? 14 : 24
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick(n => (n + 1) % 1000), 80)
    return () => clearInterval(id)
  }, [])

  return (
    <View style={[styles.wave, compact && styles.waveCompact]}>
      {Array.from({ length: count }, (_, i) => {
        const wave = Math.abs(Math.sin(tick * 0.45 + i * 0.62))
        const shape = 0.4 + 0.6 * Math.sin((i / Math.max(count - 1, 1)) * Math.PI)
        const amp = (compact ? 4 : 6) + volume * (compact ? 7 : 12)
        return (
          <View
            key={i}
            style={{
              width: 2,
              height: 3 + amp * (0.35 + wave) * shape,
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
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
  caret: {
    width: 2.5,
    height: 24,
    borderRadius: 1,
    backgroundColor: '#17301C',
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
