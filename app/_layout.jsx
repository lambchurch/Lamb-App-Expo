import { router } from 'expo-router'
import { useLayoutEffect, useEffect } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import Toast from 'react-native-toast-message'
import { Provider, useSelector } from 'react-redux'
import { persistStore } from 'redux-persist'
import { PersistGate } from 'redux-persist/integration/react'

import RootNavigator from '@/navigation/RootNavigator'
import WebSocketService from '@/services/websocket.service'
import { store } from '@/store'

const persistor = persistStore(store)

/** 全局 WS 连接管理 */
function WSProvider({ children }) {
  const token = useSelector(state => state.user.token)

  useEffect(() => {
    const ws = WebSocketService.getInstance()
    if (token) {
      ws.connect(token)
    }
    return () => {
      if (token){
        ws.disconnect()
      }
      // ws.disconnect()
    }
  }, [token])

  return children
}

export default function RootLayout() {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <SafeAreaProvider>
            <WSProvider>
              <RootNavigator />
              <Toast />
            </WSProvider>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </PersistGate>
    </Provider>
  )
}
