import { useEffect, useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'

import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
  selecting?: boolean
  onSelectionChange?: (start: number, end: number) => void
}

export default function TextMessage({ message, isMine, selecting, onSelectionChange }: Props) {
  const text = message.text?.content ?? ''
  const inputRef = useRef<TextInput>(null)
  const onSelectionChangeRef = useRef(onSelectionChange)
  onSelectionChangeRef.current = onSelectionChange
  const [forcedSelection, setForcedSelection] = useState<
    { start: number; end: number } | undefined
  >()
  const color = isMine ? '#fff' : '#4D4D4C'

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

  if (selecting) {
    return (
      <TextInput
        ref={inputRef}
        value={text}
        multiline
        showSoftInputOnFocus={false}
        selectTextOnFocus
        contextMenuHidden
        underlineColorAndroid="transparent"
        {...(forcedSelection ? { selection: forcedSelection } : {})}
        selectionColor={isMine ? 'rgba(255,255,255,0.45)' : 'rgba(22,119,255,0.35)'}
        onSelectionChange={event => {
          const { start, end } = event.nativeEvent.selection
          onSelectionChange?.(start, end)
        }}
        style={{
          fontSize: 16,
          color,
          padding: 0,
          margin: 0,
          minWidth: 24,
        }}
      />
    )
  }

  return (
    <View>
      <Text className={`text-base leading-6 ${isMine ? 'text-white' : 'text-[#4D4D4C]'}`}>
        {text}
      </Text>
    </View>
  )
}
