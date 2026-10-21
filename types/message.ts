// 消息内容类型
export type ContentType = 'text' | 'voice' | 'media' | 'file' | 'link'
export type DestinationType = 'member' | 'group'

// 各内容载体
export interface TextContent {
  content: string,
  mentioned?: string
}

export interface VoiceContent {
  url: string
  duration: number
}

export interface MediaContent {
  thumbnail: string
  hd: string
  original: string
  /** 媒体大类 */
  type?: 'image' | 'video'
  /** 文件格式，如 mp4 / mov / jpg，来自文件名后缀 */
  mediaType?: string
}

export interface FileContent {
  hash: string
  name: string
  size: number
  url: string
  /** 下载接口 /api/im/member/files/download/{fileId} */
  fileId?: string | number
}

export interface LinkContent {
  link: string
  title: string
  summary: string
  thumbnail: string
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
  /** 本地上传状态，不会发给服务端 */
  uploadStatus?: 'uploading' | 'failed' | 'done'
  /** 0-100 */
  uploadProgress?: number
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
