import { useEffect, useMemo, useRef, useState } from 'react'
import { Platform, Text, TextInput, useWindowDimensions, View } from 'react-native'

import { useTextCipherVersion } from '@/hooks/useOrgAesKey'
import { textMessageBody } from '@/services/text-cipher'
import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  selecting?: boolean
  onSelectionChange?: (start: number, end: number) => void
}

export default function TextMessage({ message, isMine, selecting, onSelectionChange }: Props) {
  const cipherVersion = useTextCipherVersion()
  const text = useMemo(() => textMessageBody(message.text), [message.text, cipherVersion])
  const inputRef = useRef<TextInput>(null)
  const onSelectionChangeRef = useRef(onSelectionChange)
  onSelectionChangeRef.current = onSelectionChange
  const [forcedSelection, setForcedSelection] = useState<
    { start: number; end: number } | undefined
  >()
  const color = isMine ? '#fff' : '#4D4D4C'
  // 和正文 Text 的 text-base / leading-6 对齐，并套上同样的 1.6 倍上限。
  // iOS 的 TextInput 不会按系统字号放大 style 里的 fontSize，不自己乘的话长按选字时会变小。
  const { fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, 1.6)
  const fontSize = 16 * scale
  const lineHeight = 24 * scale
  // iOS Text 会把 lineHeight 多出的空间上下均分，TextInput 不会，选中时文字会偏下。
  const iosGlyphNudge = Platform.OS === 'ios' ? -((lineHeight - fontSize * (19 / 16)) / 2) : 0

  useEffect(() => {
    if (!selecting) {
      setForcedSelection(undefined)
      return
    }
    setForcedSelection({ start: 0, end: text.length })
    onSelectionChangeRef.current?.(0, text.length)
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 40)
    const releaseTimer = setTimeout(() => setForcedSelection(undefined), 400)
    return () => {
      clearTimeout(focusTimer)
      clearTimeout(releaseTimer)
    }
  }, [selecting, text.length])

  return (
    <View>
      {selecting ? (
        <TextInput
          ref={inputRef}
          value={text}
          multiline
          scrollEnabled={false}
          showSoftInputOnFocus={false}
          selectTextOnFocus
          // 安卓隐藏菜单会取消选区，长按就拖不出范围。
          contextMenuHidden={Platform.OS === 'ios'}
          allowFontScaling={false}
          underlineColorAndroid="transparent"
          textAlignVertical="top"
          {...(forcedSelection ? { selection: forcedSelection } : {})}
          selectionColor={isMine ? 'rgba(255,255,255,0.45)' : 'rgba(22,119,255,0.35)'}
          onSelectionChange={event => {
            const { start, end } = event.nativeEvent.selection
            onSelectionChange?.(start, end)
          }}
          style={{
            fontSize,
            lineHeight,
            color,
            paddingTop: 0,
            paddingBottom: 0,
            paddingHorizontal: 0,
            margin: 0,
            minWidth: 24,
            includeFontPadding: false,
            transform: [{ translateY: iosGlyphNudge }],
          }}
        />
      ) : (
        <Text className={`text-base leading-6 ${isMine ? 'text-white' : 'text-[#4D4D4C]'}`}>
          {text}
        </Text>
      )}
    </View>
  )
}
