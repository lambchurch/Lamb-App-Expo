import { createSlice } from '@reduxjs/toolkit'

const initialState = {
  friendsList: [],
}

const friendsSlice = createSlice({
  name: 'friends',
  initialState,
  reducers: {
    setFriendsList: (state, action) => {
      state.friendsList = action.payload
    },
  },
})

export const { setFriendsList } = friendsSlice.actions

export default friendsSlice.reducer
