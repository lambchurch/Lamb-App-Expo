import Constants from 'expo-constants'

const extra = (Constants.expoConfig?.extra ?? {}) as {
  apiBaseUrl?: string
  wsUrl?: string
}

function trimSlash(value?: string) {
  return (value || '').replace(/\/$/, '')
}

export const API_BASE_URL = trimSlash(
  extra.apiBaseUrl || process.env.EXPO_PUBLIC_BASE_URL || 'http://ark-im.dev.psyche2024.com'
)

export const WS_BASE_URL =
  extra.wsUrl ||
  process.env.EXPO_PUBLIC_WS_URL ||
  API_BASE_URL.replace(/^http/, 'ws')
