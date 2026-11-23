import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AppState,
  Dimensions,
  Keyboard,
  Platform,
  StatusBar,
  type AppStateStatus,
  type KeyboardEvent,
} from 'react-native'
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

function androidLift(reported: number, bottomInset: number, screenHeight: number) {
  // reported 不含导航栏。输入框贴着屏幕底，补上这段才贴住键盘上沿。
  return Math.min(reported + bottomInset, Math.round(screenHeight * 0.65))
}

export function useKeyboardHeight() {
  const [height, setHeight] = useState(0)
  const [shown, setShown] = useState(false)
  const panelHeightRef = useRef(DEFAULT_PANEL_HEIGHT)
  const panelMeasuredRef = useRef(false)
  const bottomInset = Math.min(48, Math.round(useSafeAreaInsets().bottom))
  const bottomInsetRef = useRef(bottomInset)
  const settledRef = useRef(0)
  const activeAtRef = useRef(0)
  const dropTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  bottomInsetRef.current = bottomInset

  const apply = useCallback((next: number, nextShown: boolean) => {
    setHeight(next)
    setShown(nextShown)
  }, [])

  useEffect(() => {
    const clearDrop = () => {
      if (!dropTimerRef.current) return
      clearTimeout(dropTimerRef.current)
      dropTimerRef.current = null
    }

    const dropIfStillHere = (delay: number) => {
      clearDrop()
      dropTimerRef.current = setTimeout(() => {
        dropTimerRef.current = null
        if (AppState.currentState !== 'active') return
        if (Keyboard.isVisible()) return
        settledRef.current = 0
        apply(0, false)
      }, delay)
    }

    const show = (event: KeyboardEvent) => {
      clearDrop()
      const reported = reportedHeight(event)
      if (reported < 80) {
        if (Platform.OS === 'android') {
          dropIfStillHere(450)
          return
        }
        settledRef.current = 0
        apply(0, false)
        return
      }
      const screenHeight = Dimensions.get('screen').height
      let next =
        Platform.OS === 'android'
          ? androidLift(reported, bottomInsetRef.current, screenHeight)
          : iosInset(event)
      if (next <= 0) {
        settledRef.current = 0
        apply(0, false)
        return
      }
      // 回到前台的头一秒，导航栏 inset 会把上报高度抖高。不允许比离开前更高。
      const sinceActive = Date.now() - activeAtRef.current
      if (
        Platform.OS === 'android' &&
        settledRef.current > 0 &&
        next > settledRef.current &&
        sinceActive < 1000
      ) {
        next = settledRef.current
      } else {
        settledRef.current = next
        // 面板和键盘用同一段高度，实机才不会少掉导航栏那几行。
        if (next > panelHeightRef.current && next < screenHeight * 0.65) {
          panelHeightRef.current = next
          panelMeasuredRef.current = true
        }
      }
      apply(next, true)
    }

    const hide = () => {
      if (Platform.OS !== 'android') {
        settledRef.current = 0
        apply(0, false)
        return
      }
      // 切主界面时系统会先发 hide。这时把垫高清掉，adjustPan 会把窗口顶上去，
      // 回来再垫一次，输入框就悬空。人还在前台才收起。
      if (AppState.currentState !== 'active') return
      dropIfStillHere(450)
    }

    const onAppState = (next: AppStateStatus) => {
      if (Platform.OS !== 'android') return
      if (next === 'background' || next === 'inactive') {
        clearDrop()
        return
      }
      if (next !== 'active') return
      activeAtRef.current = Date.now()
      if (settledRef.current > 0) dropIfStillHere(700)
    }

    activeAtRef.current = Date.now()
    const subs = [
      Keyboard.addListener('keyboardWillShow', show),
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardDidChangeFrame', show),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidHide', hide),
      AppState.addEventListener('change', onAppState),
    ]
    return () => {
      clearDrop()
      subs.forEach(sub => sub.remove())
    }
  }, [apply])

  const panelHeight =
    Platform.OS === 'android' && !panelMeasuredRef.current
      ? DEFAULT_PANEL_HEIGHT + bottomInset
      : panelHeightRef.current

  return { height, shown, panelHeight }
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
