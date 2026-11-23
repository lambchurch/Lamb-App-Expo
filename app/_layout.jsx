import { useEffect, useState } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import Toast from 'react-native-toast-message'
import { Provider, useDispatch } from 'react-redux'
import { persistStore } from 'redux-persist'
import { PersistGate } from 'redux-persist/integration/react'

import { VoiceOverlayHost } from '@/components/chat/VoiceRecordOverlay'
import { useGetuiPush } from '@/hooks/useGetuiPush'
import { useOrgAesKey } from '@/hooks/useOrgAesKey'
import { useWebSocketGateway } from '@/hooks/useWebSocket'
import RootNavigator from '@/navigation/RootNavigator'
import { hydrateAuthToken, store } from '@/store'

const persistor = persistStore(store)

function WebSocketGateway() {
  useWebSocketGateway()
  return null
}

function OrgKeyGateway() {
  useOrgAesKey()
  return null
}

function PushGateway() {
  useGetuiPush()
  return null
}

function AuthHydration({ children }) {
  const dispatch = useDispatch()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    dispatch(hydrateAuthToken())
      .unwrap()
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [dispatch])

  if (!ready) return null
  return children
}

export default function RootLayout() {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <AuthHydration>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
              <WebSocketGateway />
              <OrgKeyGateway />
              <PushGateway />
              <RootNavigator />
              <VoiceOverlayHost />
              <Toast />
            </SafeAreaProvider>
          </GestureHandlerRootView>
        </AuthHydration>
      </PersistGate>
    </Provider>
  )
}
