import Constants from 'expo-constants'

const extra = (Constants.expoConfig?.extra ?? {}) as {
  apiBaseUrl?: string
  wsUrl?: string
  getui?: {
    appId?: string
    appKey?: string
    appSecret?: string
  }
}

function trimSlash(value?: string) {
  return (value || '').replace(/\/$/, '')
}

export const API_BASE_URL = trimSlash(
  extra.apiBaseUrl || process.env.EXPO_PUBLIC_BASE_URL || 'https://ark-im.dev.psyche2024.com'
)

export const WS_BASE_URL =
  extra.wsUrl || process.env.EXPO_PUBLIC_WS_URL || API_BASE_URL.replace(/^http/, 'ws')

export const GETUI_APP_ID = extra.getui?.appId || process.env.EXPO_PUBLIC_GETUI_APPID || ''

export const GETUI_APP_KEY = extra.getui?.appKey || process.env.EXPO_PUBLIC_GETUI_APPKEY || ''

export const GETUI_APP_SECRET =
  extra.getui?.appSecret || process.env.EXPO_PUBLIC_GETUI_APPSECRET || ''
