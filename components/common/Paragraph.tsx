import { Text, View } from 'react-native'

interface ParagraphProps {
  children: React.ReactNode
  bold?: boolean
}

export default function Paragraph({ children, bold = false }: ParagraphProps) {
  return (
    <Text className={`text-base leading-5 text-gray-800 mb-4 ${bold ? 'font-semibold' : ''}`}>
      {children}
    </Text>
  )
}
