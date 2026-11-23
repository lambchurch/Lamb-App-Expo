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
      className="flex w-full flex-row items-center justify-center rounded-lg bg-zinc-200/80 px-2 py-2"
      style={{ minHeight: 36 }}
    >
      <Icons.EvilIcons name="search" size={24} color="#b5bec4" />
      <Text className="ml-1 text-base text-gray-400" numberOfLines={1}>
        搜索
      </Text>
    </TouchableOpacity>
  )
}
