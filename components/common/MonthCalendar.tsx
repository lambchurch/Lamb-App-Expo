import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import Icons from '@/components/common/Icons'

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const ITEM_HEIGHT = 44
const VISIBLE_ROWS = 5

export type MonthCalendarProps = {
  /** 有记录或需要高亮的日期，格式 YYYY-MM-DD */
  markedDays?: ReadonlySet<string>
  /** 未标记的日期不可点。默认所有日期都可点 */
  disableUnmarked?: boolean
  onSelectDay?: (dateKey: string) => void
  pickerTitle?: string
  minYear?: number
  maxYear?: number
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function dateKey(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`
}

function monthCells(year: number, month: number) {
  const firstWeekday = new Date(year, month, 1).getDay()
  const count = new Date(year, month + 1, 0).getDate()
  const cells: (number | null)[] = Array(firstWeekday).fill(null)
  for (let day = 1; day <= count; day += 1) cells.push(day)
  while (cells.length % 7) cells.push(null)
  return cells
}

function Wheel({
  items,
  value,
  format,
  onChange,
}: {
  items: number[]
  value: number
  format: (value: number) => string
  onChange: (value: number) => void
}) {
  const ref = useRef<ScrollView>(null)
  useEffect(() => {
    const next = Math.max(0, items.indexOf(value))
    const frame = requestAnimationFrame(() => {
      ref.current?.scrollTo({ y: next * ITEM_HEIGHT, animated: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [items, value])

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.y / ITEM_HEIGHT)
    const clamped = Math.min(items.length - 1, Math.max(0, next))
    if (items[clamped] !== value) onChange(items[clamped])
  }

  return (
    <View style={{ height: ITEM_HEIGHT * VISIBLE_ROWS, flex: 1 }}>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: ITEM_HEIGHT * 2,
          left: 12,
          right: 12,
          height: ITEM_HEIGHT,
          borderRadius: 8,
          backgroundColor: '#F2F2F2',
        }}
      />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        contentContainerStyle={{ paddingVertical: ITEM_HEIGHT * 2 }}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={event => {
          const speed = Math.abs(event.nativeEvent.velocity?.y || 0)
          if (speed < 0.05) settle(event)
        }}
      >
        {items.map(item => (
          <View
            key={item}
            style={{ height: ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 18, color: item === value ? '#111' : '#C8C8C8' }}>
              {format(item)}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

function YearMonthPicker({
  visible,
  title,
  year,
  month,
  years,
  maxYear,
  maxMonth,
  onCancel,
  onConfirm,
}: {
  visible: boolean
  title: string
  year: number
  month: number
  years: number[]
  maxYear: number
  maxMonth: number
  onCancel: () => void
  onConfirm: (year: number, month: number) => void
}) {
  const insets = useSafeAreaInsets()
  const [draftYear, setDraftYear] = useState(year)
  const [draftMonth, setDraftMonth] = useState(month)
  const months = useMemo(() => {
    const last = draftYear === maxYear ? maxMonth : 12
    return Array.from({ length: last }, (_, index) => index + 1)
  }, [draftYear, maxMonth, maxYear])

  useEffect(() => {
    if (!visible) return
    setDraftYear(year)
    setDraftMonth(month)
  }, [month, visible, year])

  useEffect(() => {
    if (!months.includes(draftMonth)) setDraftMonth(months[months.length - 1])
  }, [draftMonth, months])

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View className="flex-1 justify-end bg-black/40">
        <Pressable className="flex-1" onPress={onCancel} />
        <View
          className="rounded-t-2xl bg-white"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <Text className="px-5 py-4 text-base text-[#111]">{title}</Text>
          <View className="h-px bg-[#eee]" />
          <View className="flex-row px-6 py-2">
            <Wheel
              items={years}
              value={draftYear}
              format={item => String(item)}
              onChange={setDraftYear}
            />
            <Wheel items={months} value={draftMonth} format={pad} onChange={setDraftMonth} />
          </View>
          <View className="flex-row px-5 pt-2">
            <Pressable
              onPress={onCancel}
              className="mr-3 h-11 flex-1 items-center justify-center rounded-lg bg-[#F5F5F5]"
            >
              <Text className="text-base text-[#111]">取消</Text>
            </Pressable>
            <Pressable
              onPress={() => onConfirm(draftYear, draftMonth)}
              className="h-11 flex-1 items-center justify-center rounded-lg bg-[#07C160]"
            >
              <Text className="text-base text-white">确定</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

export default function MonthCalendar({
  markedDays,
  disableUnmarked = false,
  onSelectDay,
  pickerTitle = '选择日期',
  minYear,
  maxYear,
}: MonthCalendarProps) {
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth()
  const todayKey = dateKey(currentYear, currentMonth, now.getDate())
  const [year, setYear] = useState(currentYear)
  const [month, setMonth] = useState(currentMonth)
  const [picking, setPicking] = useState(false)

  const years = useMemo(() => {
    const start = minYear ?? currentYear - 10
    const end = maxYear ?? currentYear
    const list: number[] = []
    for (let value = start; value <= end; value += 1) list.push(value)
    return list
  }, [currentYear, maxYear, minYear])

  const cells = monthCells(year, month)

  return (
    <View className="bg-white">
      <Pressable
        onPress={() => setPicking(true)}
        className="flex-row items-center self-start px-4 py-3"
        hitSlop={8}
      >
        <Text className="text-sm text-[#666]">
          {year}年{month + 1}月
        </Text>
        <Icons.Ionicons name="chevron-down" size={14} color="#888" style={{ marginLeft: 4 }} />
      </Pressable>
      <View className="flex-row px-2">
        {WEEK.map(label => (
          <Text key={label} className="flex-1 text-center text-xs text-[#bbb]">
            {label}
          </Text>
        ))}
      </View>
      <View className="mt-2 flex-row flex-wrap px-2">
        {cells.map((day, index) => {
          if (!day) {
            return <View key={`empty-${year}-${month}-${index}`} className="h-12 w-[14.28%]" />
          }
          const key = dateKey(year, month, day)
          const marked = markedDays?.has(key) ?? false
          const enabled = disableUnmarked ? marked : true
          const isToday = key === todayKey
          return (
            <Pressable
              key={key}
              disabled={!enabled}
              onPress={() => onSelectDay?.(key)}
              className="h-12 w-[14.28%] items-center"
            >
              <View
                className={`h-8 w-8 items-center justify-center rounded-full ${
                  isToday && enabled ? 'bg-[#07C160]' : ''
                }`}
              >
                <Text
                  className={`text-base ${
                    isToday && enabled ? 'text-white' : enabled ? 'text-[#111]' : 'text-[#ddd]'
                  }`}
                >
                  {day}
                </Text>
              </View>
              {isToday ? <Text className="text-[10px] text-[#07C160]">今天</Text> : null}
            </Pressable>
          )
        })}
      </View>
      <YearMonthPicker
        visible={picking}
        title={pickerTitle}
        year={year}
        month={month + 1}
        years={years}
        maxYear={maxYear ?? currentYear}
        maxMonth={currentMonth + 1}
        onCancel={() => setPicking(false)}
        onConfirm={(nextYear, nextMonth) => {
          setYear(nextYear)
          setMonth(nextMonth - 1)
          setPicking(false)
        }}
      />
    </View>
  )
}
