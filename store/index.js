import AsyncStorage from '@react-native-async-storage/async-storage'
import { configureStore } from '@reduxjs/toolkit'
import { setupListeners } from '@reduxjs/toolkit/query'
import { persistReducer } from 'redux-persist'

//? Reducers
import friendsReducer from './slices/friends.slice'
import messagesReducer from './slices/messages.slice'
import userReducer from './slices/user.slice'

import apiSlice from '@/services/api'
//? Actions
export * from './slices/user.slice'
export * from './slices/friends.slice'
export * from './slices/messages.slice'

const persistConfig = {
  key: 'root',
  version: 1,
  storage: AsyncStorage,
}

const friendsPersistedReducer = persistReducer(persistConfig, friendsReducer)

export const store = configureStore({
  reducer: {
    user: userReducer,
    friends: friendsPersistedReducer,
    messages: messagesReducer,
    [apiSlice.reducerPath]: apiSlice.reducer,
  },
  middleware: getDefaultMiddleware =>
    getDefaultMiddleware({
      serializableCheck: false,
    }).concat(apiSlice.middleware),
})

setupListeners(store.dispatch)
