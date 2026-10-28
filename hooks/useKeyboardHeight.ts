import { useEffect, useState } from 'react'
import { Dimensions, Keyboard, type KeyboardEvent } from 'react-native'

function insetFromEvent(event: KeyboardEvent) {
  const { height, screenY } = event.endCoordinates
  const fromY = Math.max(0, Dimensions.get('window').height - screenY)
  return Math.max(Math.ceil(height || 0), Math.ceil(fromY))
}

export function useKeyboardHeight() {
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const show = (event: KeyboardEvent) => setHeight(insetFromEvent(event))
    const hide = () => setHeight(0)
    const subs = [
      Keyboard.addListener('keyboardWillShow', show),
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidHide', hide),
    ]
    return () => {
      subs.forEach(sub => sub.remove())
    }
  }, [])

  return height
}
