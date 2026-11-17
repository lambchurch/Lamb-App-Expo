import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Pressable, View, Text, StyleSheet, useWindowDimensions } from 'react-native'

import Icons from '@/components/common/Icons'

export type MenuAnchor = { x: number; y: number; width: number; height: number }

type MenuConfig = {
  anchor: MenuAnchor
  showCopy?: boolean
  showQuote?: boolean
  showLocate?: boolean
  onCopy?: () => void
  onQuote?: () => void
  onLocate?: () => void
  onClose: () => void
}

type MenuContextValue = {
  open: (config: MenuConfig) => void
  close: () => void
  setTextSelecting: (selecting: boolean) => void
}

const MenuContext = createContext<MenuContextValue>({
  open: () => {},
  close: () => {},
  setTextSelecting: () => {},
})

export function useMessageActionMenu() {
  return useContext(MenuContext)
}

const ITEM_W = 88
const MENU_H = 78
const HOLE_PAD = 28
const FONT_SCALE_CAP = 1.6

export function MessageActionMenuProvider({
  children,
  onTextSelectingChange,
}: {
  children: ReactNode
  onTextSelectingChange?: (selecting: boolean) => void
}) {
  const [config, setConfig] = useState<MenuConfig | null>(null)
  const onTextSelectingChangeRef = useRef(onTextSelectingChange)
  onTextSelectingChangeRef.current = onTextSelectingChange
  const selectingCount = useRef(0)
  const setTextSelecting = useCallback((selecting: boolean) => {
    selectingCount.current = Math.max(0, selectingCount.current + (selecting ? 1 : -1))
    onTextSelectingChangeRef.current?.(selectingCount.current > 0)
  }, [])

  const open = useCallback((next: MenuConfig) => {
    setConfig(prev => {
      if (prev && prev !== next) prev.onClose()
      return next
    })
  }, [])

  const close = useCallback(() => {
    setConfig(prev => {
      prev?.onClose()
      return null
    })
  }, [])

  return (
    <MenuContext.Provider value={{ open, close, setTextSelecting }}>
      <View style={styles.host}>
        {children}
        {config ? <MenuOverlay config={config} onRequestClose={close} /> : null}
      </View>
    </MenuContext.Provider>
  )
}

function MenuOverlay({
  config,
  onRequestClose,
}: {
  config: MenuConfig
  onRequestClose: () => void
}) {
  const wrapRef = useRef<View>(null)
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null)
  const { width: screenWidth, fontScale } = useWindowDimensions()
  const scale = Math.min(fontScale, FONT_SCALE_CAP)
  const itemW = Math.round(ITEM_W * scale)
  const menuH = Math.round(MENU_H * scale)
  const iconSize = Math.round(22 * scale)
  const labelSize = Math.round(12 * scale)

  useEffect(() => {
    wrapRef.current?.measureInWindow((x, y) => setOrigin({ x, y }))
  }, [config.anchor])

  const count = [config.showCopy, config.showQuote, config.showLocate].filter(Boolean).length
  const menuW = Math.max(1, count) * itemW + Math.round(8 * scale)
  const local = origin
    ? {
        x: config.anchor.x - origin.x,
        y: config.anchor.y - origin.y,
        width: config.anchor.width,
        height: config.anchor.height,
      }
    : config.anchor

  const left = Math.min(
    Math.max(12, local.x + local.width / 2 - menuW / 2),
    screenWidth - menuW - 12
  )
  const placeAbove = local.y > menuH + 56
  const top = placeAbove ? local.y - menuH - 10 : local.y + local.height + 10
  const hole = {
    x: Math.max(0, local.x - HOLE_PAD),
    y: Math.max(0, local.y - HOLE_PAD),
    width: local.width + HOLE_PAD * 2,
    height: local.height + HOLE_PAD * 2,
  }

  return (
    <View ref={wrapRef} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable
        style={[styles.dismiss, { top: 0, left: 0, right: 0, height: hole.y }]}
        onPress={onRequestClose}
      />
      <Pressable
        style={[styles.dismiss, { top: hole.y + hole.height, left: 0, right: 0, bottom: 0 }]}
        onPress={onRequestClose}
      />
      <Pressable
        style={[styles.dismiss, { top: hole.y, left: 0, width: hole.x, height: hole.height }]}
        onPress={onRequestClose}
      />
      <Pressable
        style={[
          styles.dismiss,
          { top: hole.y, left: hole.x + hole.width, right: 0, height: hole.height },
        ]}
        onPress={onRequestClose}
      />
      <View
        style={[
          styles.menu,
          { left, top, width: menuW, height: menuH, borderRadius: Math.round(12 * scale) },
        ]}
      >
        {config.showCopy ? (
          <Pressable style={[styles.item, { minWidth: itemW }]} onPress={config.onCopy}>
            <Icons.Ionicons name="copy-outline" size={iconSize} color="#fff" />
            <Text allowFontScaling={false} style={[styles.label, { fontSize: labelSize }]}>
              复制
            </Text>
          </Pressable>
        ) : null}
        {config.showQuote ? (
          <Pressable style={[styles.item, { minWidth: itemW }]} onPress={config.onQuote}>
            <Icons.Ionicons name="arrow-undo-outline" size={iconSize} color="#fff" />
            <Text allowFontScaling={false} style={[styles.label, { fontSize: labelSize }]}>
              引用
            </Text>
          </Pressable>
        ) : null}
        {config.showLocate ? (
          <Pressable style={[styles.item, { minWidth: itemW }]} onPress={config.onLocate}>
            <Icons.Ionicons name="locate-outline" size={iconSize} color="#fff" />
            <Text allowFontScaling={false} style={[styles.label, { fontSize: labelSize }]}>
              定位到原文
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
  dismiss: {
    position: 'absolute',
  },
  menu: {
    position: 'absolute',
    backgroundColor: 'rgba(50,50,50,0.96)',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 20,
  },
  item: {
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  label: {
    color: '#fff',
  },
})
