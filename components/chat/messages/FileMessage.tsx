import { View, Text, TouchableOpacity } from 'react-native'

import Icons from '@/components/common/Icons'
import { WSMessage } from '@/types/message'

interface Props {
  message: WSMessage
  isMine: boolean
}

/** 格式化文件大小 */
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

/** 根据文件后缀获取图标名 */
function getFileIcon(name: string): any {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  const iconMap: Record<string, string> = {
    pdf: 'document-text',
    doc: 'document-text',
    docx: 'document-text',
    xls: 'grid',
    xlsx: 'grid',
    ppt: 'easel',
    pptx: 'easel',
    zip: 'archive',
    rar: 'archive',
    '7z': 'archive',
  }
  return iconMap[ext] || 'document'
}

export default function FileMessage({ message, isMine }: Props) {
  const file = message.file
  if (!file) return null

  return (
    <TouchableOpacity
      onPress={() => console.log('Open file:', file.url)}
      className="flex-row items-center"
      style={{ minWidth: 180 }}
    >
      <View
        className={`w-10 h-10 rounded-lg items-center justify-center ${
          isMine ? 'bg-white/20' : 'bg-blue-50'
        }`}
      >
        <Icons.Ionicons
          name={getFileIcon(file.name)}
          size={22}
          color={isMine ? '#fff' : '#1677FF'}
        />
      </View>
      <View className="flex-1 ml-3">
        <Text
          className={`text-sm font-medium ${isMine ? 'text-white' : 'text-gray-800'}`}
          numberOfLines={1}
        >
          {file.name}
        </Text>
        <Text className={`text-xs mt-0.5 ${isMine ? 'text-white/70' : 'text-gray-400'}`}>
          {formatFileSize(file.size)}
        </Text>
      </View>
    </TouchableOpacity>
  )
}
