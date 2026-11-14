import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Device from 'expo-device'
import {
  AppState,
  DeviceEventEmitter,
  NativeAppEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
  Settings,
} from 'react-native'
import Getui from 'react-native-getui'

import { API_BASE_URL, GETUI_APP_ID } from '@/services/app-env'
import { getToken } from '@/services/auth-token'
import { openPushConversation } from '@/utils/openPushConversation'

const PRIVACY_KEY = 'GetuiPrivacyAgreed'
const CID_STORAGE_KEY = 'getui.cid'

const IOS_EVENTS = [
  'GeTuiSdkDidRegisterClient',
  'GeTuiSdkDidOccurError',
  'GeTuiSdkwillPresentNotification',
  'GeTuiSdkDidReceiveNotification',
  'GeTuiSdkDidReceiveSlience',
  'clickRemoteNotification',
  'voipPushPayload',
] as const

let lastCid = ''
let started = false
let listenersAttached = false
let lastBoundCid = ''
let lastBoundAuthToken = ''
let bindInFlightCid = ''
let bindEnabled = true
let lastBadge = 0
let badgeResyncTimers: ReturnType<typeof setTimeout>[] = []

type GetuiListener = { remove: () => void }

type GetuiRemoteNotification = {
  type?: 'cid' | 'payload' | 'cmd' | 'notificationArrived' | 'notificationClicked' | string
  cid?: string
  payload?: unknown
  [key: string]: unknown
}

function isNativeGetuiAvailable() {
  return Platform.OS !== 'web' && !!NativeModules.GetuiModule
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>
    } catch {
      return null
    }
  }
  return null
}

export function extractPushExtras(input: unknown) {
  const root = asRecord(input)
  if (!root) return null
  const nestedUserInfo = asRecord(root.userInfo)
  const candidates = [
    root,
    asRecord(root.payload),
    nestedUserInfo,
    asRecord(root.extras),
    asRecord(root.payloadMsg),
    asRecord(nestedUserInfo?.payload),
    asRecord(nestedUserInfo?.extras),
  ].filter(Boolean) as Record<string, unknown>[]

  for (const item of candidates) {
    const rawType = String(item.dtype || item.type || '')
    const destination = item.destination ?? item.id ?? item.friendId ?? item.groupId
    if (
      (rawType === 'member' || rawType === 'group' || rawType === 'friend') &&
      destination != null &&
      String(destination) !== ''
    ) {
      return {
        dtype: rawType === 'friend' ? 'member' : rawType,
        destination,
        name: (item.name || item.displayName) as string | undefined,
        avatar: item.avatar as string | undefined,
      }
    }
  }
  return null
}

async function requestAndroidNotificationPermission() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
  } catch {
    // 权限失败不阻断 CID
  }
}

export async function markGetuiPrivacyAgreed() {
  await AsyncStorage.setItem(PRIVACY_KEY, '1')
  if (Platform.OS === 'ios') {
    Settings.set({ [PRIVACY_KEY]: true })
  }
}

export async function hasGetuiPrivacyAgreed() {
  const stored = await AsyncStorage.getItem(PRIVACY_KEY)
  if (stored === '1') return true
  if (Platform.OS === 'ios' && Settings.get(PRIVACY_KEY)) return true
  return false
}

async function persistCid(cid: string) {
  if (!cid) return
  lastCid = cid
  await AsyncStorage.setItem(CID_STORAGE_KEY, cid)
  if (__DEV__) {
    console.log('[Getui] CID:', cid)
  }
  bindGetuiDevice(cid)
}

export function getLastGetuiCid() {
  return lastCid
}

function applyAppIconBadge(count: number) {
  try {
    if (isNativeGetuiAvailable()) {
      if (count <= 0) Getui.resetBadge()
      else Getui.setBadge(count)
    }
  } catch {
    // 个推未编译进当前包时忽略
  }
  try {
    NativeModules.GetuiBootstrap?.setIconBadge?.(count)
  } catch {
    // 旧包没有 setIconBadge
  }
}

export function syncAppIconBadge(count: number) {
  lastBadge = Math.max(0, Math.floor(Number(count) || 0))
  applyAppIconBadge(lastBadge)
}

/** 通知点击后个推会按 payload 再写一次角标，未读数没变时这里补一次覆盖。 */
export function resyncAppIconBadge() {
  badgeResyncTimers.forEach(clearTimeout)
  badgeResyncTimers = []
  applyAppIconBadge(lastBadge)
  for (const delay of [400, 1200]) {
    badgeResyncTimers.push(setTimeout(() => applyAppIconBadge(lastBadge), delay))
  }
}

export async function getStoredGetuiCid() {
  if (lastCid) return lastCid
  const stored = await AsyncStorage.getItem(CID_STORAGE_KEY)
  if (stored) lastCid = stored
  return stored || ''
}

export async function rememberGetuiCid(cid: string) {
  await persistCid(cid)
}

export function setGetuiDeviceBindEnabled(enabled: boolean) {
  bindEnabled = enabled
}

async function postGetuiDeviceApi(path: string, body: Record<string, unknown>) {
  const authToken = await getToken()
  if (!authToken || !body.token) return false
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Token': authToken,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const data = await res.json().catch(() => null)
    if (__DEV__) {
      console.log('[Getui]', path, res.status, data?.code, data?.msg)
    }
    if (data && typeof data.code === 'number') return data.code === 20000
    return res.ok
  } catch (error) {
    if (__DEV__) {
      console.log('[Getui]', path, 'failed', error)
    }
    return false
  } finally {
    clearTimeout(timer)
  }
}

function getDeviceDescription() {
  const constants = Platform.constants as {
    Brand?: string
    Manufacturer?: string
    Model?: string
    Release?: string
  }
  if (Platform.OS === 'android') {
    const brand = constants.Brand || constants.Manufacturer || Device.brand || 'Android'
    const model = constants.Model || Device.modelName || ''
    const release = constants.Release || Device.osVersion || String(Platform.Version)
    return [brand, model, `Android ${release}`].filter(Boolean).join(' ')
  }
  if (Platform.OS === 'ios') {
    const model = Device.modelName || Device.modelId || 'iPhone'
    return ['Apple', model, Device.osVersion].filter(Boolean).join(' ')
  }
  return Platform.OS
}

export async function bindGetuiDevice(cid?: string) {
  if (!bindEnabled) return
  const knownCid = cid || lastCid
  if (knownCid && bindInFlightCid === knownCid) return
  if (knownCid) bindInFlightCid = knownCid
  try {
    const clientId = knownCid || (await getStoredGetuiCid())
    const authToken = await getToken()
    if (!clientId || !authToken) return
    if (lastBoundCid === clientId && lastBoundAuthToken === authToken) return
    const ok = await postGetuiDeviceApi('/api/message/member/bind/device/getui', {
      token: clientId,
      devtype: 'phone',
      description: getDeviceDescription(),
    })
    if (ok) {
      lastBoundCid = clientId
      lastBoundAuthToken = authToken
    }
  } finally {
    if (knownCid && bindInFlightCid === knownCid) bindInFlightCid = ''
  }
}

export async function unbindGetuiDeviceOnManualLogout() {
  bindEnabled = false
  const clientId = await getStoredGetuiCid()
  const authToken = await getToken()
  lastBoundCid = ''
  lastBoundAuthToken = ''
  bindInFlightCid = ''
  if (!authToken) return
  await postGetuiDeviceApi('/api/message/member/unbind/device/getui', {
    token: clientId,
    devtype: 'phone',
  })
}

function handleClickPayload(payload: unknown) {
  const extras = extractPushExtras(payload)
  if (!extras) return
  openPushConversation(extras)
}

function handleAndroidNotification(params: GetuiRemoteNotification, onCid?: (cid: string) => void) {
  switch (params.type) {
    case 'cid':
      if (params.cid) {
        persistCid(params.cid)
        onCid?.(params.cid)
      }
      break
    case 'notificationClicked':
      handleClickPayload(params)
      resyncAppIconBadge()
      break
    case 'payload':
      if (AppState.currentState !== 'active') {
        handleClickPayload(params)
      }
      break
    case 'cmd':
    case 'notificationArrived':
    default:
      break
  }
}

function handleIosEvent(eventName: string, message: unknown, onCid?: (cid: string) => void) {
  if (__DEV__) {
    console.log('[Getui]', eventName, message)
  }
  switch (eventName) {
    case 'GeTuiSdkDidRegisterClient':
      if (typeof message === 'string' && message) {
        persistCid(message)
        onCid?.(message)
      }
      break
    case 'GeTuiSdkDidReceiveNotification':
    case 'clickRemoteNotification':
      handleClickPayload(message)
      resyncAppIconBadge()
      break
    case 'GeTuiSdkDidReceiveSlience':
      if (AppState.currentState !== 'active') {
        handleClickPayload(message)
      }
      break
    default:
      break
  }
}

export function subscribeGetuiEvents(onCid?: (cid: string) => void) {
  if (listenersAttached || !isNativeGetuiAvailable()) {
    return () => {}
  }
  listenersAttached = true
  const subs: GetuiListener[] = [
    DeviceEventEmitter.addListener(
      'receiveRemoteNotification',
      (params: GetuiRemoteNotification) => {
        handleAndroidNotification(params || {}, onCid)
      }
    ),
  ]

  if (Platform.OS === 'ios') {
    IOS_EVENTS.forEach(eventName => {
      subs.push(
        NativeAppEventEmitter.addListener(eventName, message => {
          handleIosEvent(eventName, message, onCid)
        })
      )
    })
  }

  return () => {
    listenersAttached = false
    subs.forEach(sub => sub.remove())
  }
}

export async function startGetuiAfterConsent() {
  if (!isNativeGetuiAvailable() || !GETUI_APP_ID) return
  await markGetuiPrivacyAgreed()
  if (started) {
    Getui.clientId(cid => {
      if (cid) persistCid(cid)
    })
    return
  }
  started = true
  await requestAndroidNotificationPermission()
  if (Platform.OS === 'android') {
    Getui.initPush()
  }
  Getui.clientId(cid => {
    if (cid) persistCid(cid)
  })
}
