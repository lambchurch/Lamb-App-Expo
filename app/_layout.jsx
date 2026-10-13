import { router } from 'expo-router'
import { useLayoutEffect, useEffect } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import Toast from 'react-native-toast-message'
import { Provider, useSelector, useDispatch } from 'react-redux'
import { persistStore } from 'redux-persist'
import { PersistGate } from 'redux-persist/integration/react'

import RootNavigator from '@/navigation/RootNavigator'
import { useGetUserInfoQuery } from '@/services'
import WebSocketService from '@/services/websocket.service'
import { store, userLogout } from '@/store'

const persistor = persistStore(store)



export default function RootLayout() {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <SafeAreaProvider>
              <RootNavigator />
              <Toast />
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </PersistGate>
    </Provider>
  )
}
