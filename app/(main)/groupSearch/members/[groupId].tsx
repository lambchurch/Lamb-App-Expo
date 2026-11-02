import { FlashList } from '@shopify/flash-list'
import { Image } from 'expo-image'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useRef, useState } from 'react'
import { Platform, Pressable, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { GroupMember, paramText, useGroupMembers } from '@/components/chat/groupRecord'
import Icons from '@/components/common/Icons'
import { getFirstLetter, plainHeaderItems, screenOptionsHasTitleBack } from '@/utils'

const DEFAULT_AVATAR = require('@/assets/images/friends.png')

export default function GroupSearchMembersScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams()
  const groupId = paramText(params.groupId)
  const groupName = paramText(params.name)
  const groupAvatar = paramText(params.avatar)
  const [keyword, setKeyword] = useState('')
  const { members } = useGroupMembers(groupId)
  const listRef = useRef<FlashList<any>>(null)

  const { listData, indexMap, letters } = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    const filtered = text
      ? members.filter(member =>
          `${member.displayName} ${member.nickname}`.toLowerCase().includes(text)
        )
      : members
    const groups = new Map<string, GroupMember[]>()
    filtered.forEach(member => {
      const letter = getFirstLetter(member.displayName)
      const list = groups.get(letter) || []
      list.push(member)
      groups.set(letter, list)
    })
    const data: any[] = []
    const map: Record<string, number> = {}
    Array.from(groups.keys())
      .sort()
      .forEach(letter => {
        map[letter] = data.length
        data.push({ type: 'header', title: letter })
        groups
          .get(letter)!
          .sort((a, b) => a.displayName.localeCompare(b.displayName))
          .forEach(member => data.push({ type: 'item', member }))
      })
    return { listData: data, indexMap: map, letters: Object.keys(map) }
  }, [keyword, members])

  const cancelButton = (
    <Pressable onPress={() => router.back()} hitSlop={8}>
      <Text className="text-base text-[#576b95]">取消</Text>
    </Pressable>
  )

  return (
    <View className="flex-1 bg-white">
      <Stack.Screen
        options={{
          ...screenOptionsHasTitleBack,
          title: '按群成员查找',
          headerLeft: () => cancelButton,
          unstable_headerLeftItems: () => plainHeaderItems(cancelButton),
        }}
      />
      <View className="px-4 py-2">
        <View className="h-9 flex-row items-center rounded-lg bg-[#F5F5F5] px-2">
          <Icons.EvilIcons name="search" size={22} color="#b2b2b2" />
          <TextInput
            value={keyword}
            onChangeText={setKeyword}
            placeholder="搜索"
            placeholderTextColor="#b2b2b2"
            className="ml-1 h-full flex-1 text-[16px] text-[#111]"
            style={
              Platform.OS === 'android'
                ? { paddingVertical: 0, textAlignVertical: 'center', includeFontPadding: false }
                : { paddingVertical: 0 }
            }
          />
        </View>
      </View>
      <FlashList
        data={listData}
        ref={listRef}
        keyExtractor={(item, index) =>
          item.type === 'header' ? `header-${item.title}` : `member-${item.member.id}-${index}`
        }
        renderItem={({ item }) => {
          if (item.type === 'header') {
            return (
              <View className="bg-[#f7f7f7] px-4 py-1">
                <Text className="text-xs text-[#888]">{item.title}</Text>
              </View>
            )
          }
          const member: GroupMember = item.member
          return (
            <Pressable
              className="flex-row items-center bg-white px-4"
              onPress={() => {
                router.push({
                  pathname: `/groupSearch/member/${groupId}`,
                  params: {
                    name: groupName,
                    avatar: groupAvatar,
                    memberId: member.id,
                    memberName: member.displayName,
                    memberAvatar: member.avatar,
                  },
                })
              }}
            >
              <Image
                source={
                  member.avatar ? { uri: member.avatar, width: 80, height: 80 } : DEFAULT_AVATAR
                }
                style={{ width: 45, height: 45, borderRadius: 8 }}
                contentFit="cover"
              />
              <View className="ml-3 h-14 flex-1 justify-center border-b border-[#000]/5">
                <Text className="text-base text-[#111]" numberOfLines={1}>
                  {member.displayName}
                </Text>
                {member.nickname ? (
                  <Text className="text-xs text-[#999]" numberOfLines={1}>
                    昵称: {member.nickname}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          )
        }}
        estimatedItemSize={56}
        ListEmptyComponent={
          <Text className="mt-16 text-center text-[#b2b2b2]">没有找到群成员</Text>
        }
      />
      {letters.length > 1 && !keyword.trim() ? (
        <View
          className="absolute right-1 items-center"
          style={{ top: insets.top + 140 }}
          pointerEvents="box-none"
        >
          {letters.map(letter => (
            <Pressable
              key={letter}
              className="px-2 py-0.5"
              onPress={() => {
                const index = indexMap[letter]
                if (index != null) listRef.current?.scrollToIndex({ index, animated: false })
              }}
            >
              <Text className="text-[11px] text-[#576b95]">{letter}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  )
}
