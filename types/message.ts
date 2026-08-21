// 消息内容类型
export type ContentType = 'text' | 'voice' | 'media' | 'file' | 'link'
export type DestinationType = 'member' | 'group'

// 各内容载体
export interface TextContent {
  content: string
}

export interface VoiceContent {
  url: string
  duration: number
}

export interface MediaContent {
  url: string
  mediaType: 'image' | 'video'
  width: number
  height: number
}

export interface FileContent {
  url: string
  name: string
  size: number
}

export interface LinkContent {
  url: string
  title: string
  description: string
}

// 完整消息结构
export interface WSMessage {
  id?: string
  createdAt: number
  source: number
  dtype: DestinationType
  destination: number
  ctype: ContentType
  quoteId?: string
  text?: TextContent
  voice?: VoiceContent
  media?: MediaContent
  file?: FileContent
  link?: LinkContent
}

// 发送消息时的参数
export interface SendMessagePayload {
  destination: number
  source: number
  dtype: DestinationType
  ctype: ContentType
  quoteId?: string
  text?: TextContent
  voice?: VoiceContent
  media?: MediaContent
  file?: FileContent
  link?: LinkContent
  id?: string
}
