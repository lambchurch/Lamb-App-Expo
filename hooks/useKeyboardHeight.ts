import { useEffect, useRef, useState } from 'react'
import { Dimensions, Keyboard, StatusBar, type KeyboardEvent } from 'react-native'

const DEFAULT_PANEL_HEIGHT = 280

function insetFromEvent(event: KeyboardEvent) {
  const windowHeight = Dimensions.get('window').height
  const screenHeight = Dimensions.get('screen').height
  const { height, screenY } = event.endCoordinates
  const reported = Math.max(0, Math.ceil(height || 0))
  const statusBar = StatusBar.currentHeight ?? 0
  // screenY 是相对整屏的坐标。窗口通常不含状态栏，用窗口高度会少算这一截。
  const covered = screenY > 0 ? Math.max(0, Math.ceil(screenHeight - screenY)) : reported
  const belowWindow = Math.max(0, screenHeight - windowHeight - statusBar)
  const overlap = Math.max(0, covered - belowWindow)

  // 窗口已经被 adjustResize 缩小：键盘顶就在窗口底边，再垫会把输入框顶到中间。
  if (overlap < 80 && reported > 80) return 0

  const cap = Math.round(screenHeight * 0.65)
  return Math.min(overlap || reported, cap)
}

export function useKeyboardHeight() {
  const [height, setHeight] = useState(0)
  const panelHeightRef = useRef(DEFAULT_PANEL_HEIGHT)

  useEffect(() => {
    const show = (event: KeyboardEvent) => setHeight(insetFromEvent(event))
    const hide = () => setHeight(0)
    const subs = [
      Keyboard.addListener('keyboardWillShow', show),
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardDidChangeFrame', show),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidHide', hide),
    ]
    return () => {
      subs.forEach(sub => sub.remove())
    }
  }, [])

  if (height > panelHeightRef.current) panelHeightRef.current = height

  return { height, panelHeight: panelHeightRef.current }
}
