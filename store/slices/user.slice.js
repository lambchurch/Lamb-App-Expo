import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'

import { clearToken, getToken, migratePersistedToken, setToken } from '@/services/auth-token'
import { closeChatDatabase } from '@/services/db'

const initialState = {
  token: '',
}

export const userLogin = createAsyncThunk('user/login', async token => {
  await setToken(token)
  return token
})

export const userLogout = createAsyncThunk('user/logout', async () => {
  await clearToken()
  try {
    await closeChatDatabase()
  } catch {
    // 关库失败不影响登出
  }
})

export const hydrateAuthToken = createAsyncThunk('user/hydrate', async () => {
  const stored = await getToken()
  if (stored) return stored
  return (await migratePersistedToken()) || ''
})

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {},
  extraReducers: builder => {
    builder
      .addCase(userLogin.fulfilled, (state, action) => {
        state.token = action.payload || ''
      })
      .addCase(userLogout.fulfilled, state => {
        state.token = ''
      })
      .addCase(userLogout.rejected, state => {
        state.token = ''
      })
      .addCase(hydrateAuthToken.fulfilled, (state, action) => {
        state.token = action.payload || ''
      })
  },
})

export default userSlice.reducer
