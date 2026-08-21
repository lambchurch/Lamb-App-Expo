import { router } from 'expo-router'
import React from 'react'
import { Text, TouchableOpacity, View } from 'react-native'

import Icons from './common/Icons'

export default function Search(props) {
  const { onPress } = props
  //? Handlers
  const handleSearch = () => {
    onPress()
  }

  //? Render(s)
  return (
    <TouchableOpacity
      onPress={handleSearch}
      className="flex flex-row rounded-lg bg-zinc-200/80 justify-center items-center p-1 w-full"
    >
      <Icons.EvilIcons name="search" size={24} color="#b5bec4" />
      <Text className="py-1 bg-transparent outline-none cursor-pointer text-gray-400 focus:border-none">
        搜索
      </Text>
    </TouchableOpacity>
  )
}
