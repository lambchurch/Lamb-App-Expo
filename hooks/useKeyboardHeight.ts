import { useCallback, useEffect, useRef, useState } from 'react'
import { Dimensions, Keyboard, Platform, StatusBar, type KeyboardEvent } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

const DEFAULT_PANEL_HEIGHT = 280

function reportedHeight(event: KeyboardEvent) {
  return Math.max(0, Math.ceil(event.endCoordinates?.height || 0))
}

function iosInset(event: KeyboardEvent) {
  const windowHeight = Dimensions.get('window').height
  const screenHeight = Dimensions.get('screen').height
  const { screenY } = event.endCoordinates
  const reported = reportedHeight(event)
  if (reported < 80 || screenHeight <= 0) return 0

  const statusBar = StatusBar.currentHeight ?? 0
  // screenY 是相对整屏的坐标。窗口通常不含状态栏，用窗口高度会少算这一截。
  const covered = screenY > 0 ? Math.max(0, Math.ceil(screenHeight - screenY)) : reported
  const belowWindow = Math.max(0, screenHeight - windowHeight - statusBar)
  const overlap = Math.max(0, covered - belowWindow)
  // 窗口已经被缩小：键盘顶就在窗口底边，再垫会把输入框顶到中间。
  if (overlap < 80) return 0

  const cap = Math.round(screenHeight * 0.65)
  return Math.min(overlap, cap)
}

export function useKeyboardHeight() {
  const [height, setHeight] = useState(0)
  const [shown, setShown] = useState(false)
  const panelHeightRef = useRef(DEFAULT_PANEL_HEIGHT)
  const bottomInset = Math.min(48, Math.round(useSafeAreaInsets().bottom))

  useEffect(() => {
    const show = (event: KeyboardEvent) => {
      const reported = reportedHeight(event)
      if (reported < 80) {
        setShown(false)
        setHeight(0)
        return
      }
      setShown(true)
      const screenHeight = Dimensions.get('screen').height
      if (reported > panelHeightRef.current && reported < screenHeight * 0.65) {
        panelHeightRef.current = reported
      }
      // 安卓窗口是 adjustNothing，系统不再平移页面。
      // reported 不含导航栏，输入框贴着屏幕底，补上这段才贴住键盘上沿。
      const next =
        Platform.OS === 'android'
          ? Math.min(reported + bottomInset, Math.round(screenHeight * 0.65))
          : iosInset(event)
      setHeight(next)
    }
    const hide = () => {
      setShown(false)
      setHeight(0)
    }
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
  }, [bottomInset])

  return { height, shown, panelHeight: panelHeightRef.current }
}

// 功能面板收起后输入框会先落到屏幕底，adjustPan 会把整页上推。
// 键盘高度再垫一次，输入框就停在中间。收起面板时先留住同样高的空白，系统就不再推。
export function useChatKeyboardLift(accessoryOpen: boolean) {
  const { height, shown, panelHeight } = useKeyboardHeight()
  const [holdSpace, setHoldSpace] = useState(false)
  const liftRef = useRef(0)
  const wasShownRef = useRef(false)
  const shownRef = useRef(shown)
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  if (height > 0) liftRef.current = height
  shownRef.current = shown

  useEffect(() => {
    if (shown) {
      wasShownRef.current = true
      return
    }
    if (!wasShownRef.current) return
    wasShownRef.current = false
    setHoldSpace(false)
  }, [shown])

  useEffect(
    () => () => {
      if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current)
    },
    []
  )

  const holdForKeyboard = useCallback(() => {
    if (Platform.OS !== 'android') return
    if (releaseTimerRef.current) {
      clearTimeout(releaseTimerRef.current)
      releaseTimerRef.current = null
    }
    setHoldSpace(true)
  }, [])

  const releaseHold = useCallback(() => {
    if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current)
    releaseTimerRef.current = setTimeout(() => {
      releaseTimerRef.current = null
      if (!shownRef.current) setHoldSpace(false)
    }, 400)
  }, [])

  const windowHeight = Dimensions.get('window').height
  const holdHeight =
    liftRef.current > 0 ? liftRef.current : Math.max(panelHeight, Math.round(windowHeight * 0.45))
  const reserve = Platform.OS === 'android' && !accessoryOpen && (shown || holdSpace)
  return {
    panelHeight,
    holdForKeyboard,
    releaseHold,
    composerStyle: {
      paddingBottom: Platform.OS === 'android' && (accessoryOpen || shown || holdSpace) ? 8 : 40,
      marginBottom: reserve ? (shown && height > 0 ? height : holdHeight) : 0,
    },
  }
}
