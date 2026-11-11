import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'

import { clearToken, getToken, migratePersistedToken, setToken } from '@/services/auth-token'
import { closeChatDatabase } from '@/services/db'
import { unbindGetuiDeviceOnManualLogout } from '@/services/getui'
import { clearOrgAesKey } from '@/services/org-aes-key'

const initialState = {
  token: '',
}

export const userLogin = createAsyncThunk('user/login', async token => {
  await setToken(token)
  return token
})

export const userLogout = createAsyncThunk('user/logout', async payload => {
  if (payload?.unbindDevice) {
    try {
      await unbindGetuiDeviceOnManualLogout()
    } catch {
      // 解绑失败仍退出
    }
  }
  await clearToken()
  try {
    await clearOrgAesKey()
  } catch {
    // 密钥删除失败仍继续登出
  }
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
