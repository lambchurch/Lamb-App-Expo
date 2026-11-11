import { textMessageBody } from '@/services/text-cipher'

// 消息内容类型
export type ContentType = 'text' | 'voice' | 'media' | 'file' | 'link'
export type DestinationType = 'member' | 'group'
// 各内容载体
export interface TextContent {
  /** 上一条 signature 解密后的内容；没有 signature 时是输入框原文 */
  content: string
  mentioned?: string
  /** 只在下发消息里有，发送时不带 */
  signature?: string
  /** 输入框原文的密文。为空时界面展示 content */
  hash?: string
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
  extra?: string
}

export function encodeMediaExtra(width?: number, height?: number): string | undefined {
  if (!width || !height || width <= 0 || height <= 0) return undefined
  return JSON.stringify({ width: Math.round(width), height: Math.round(height) })
}

/** 视频消息的 extra：宽高用于气泡比例，thumbnail 是封面图地址。 */
export function encodeVideoExtra(
  width?: number,
  height?: number,
  thumbnail?: string
): string | undefined {
  const payload: Record<string, number | string> = {}
  if (width && height && width > 0 && height > 0) {
    payload.width = Math.round(width)
    payload.height = Math.round(height)
  }
  if (thumbnail) payload.thumbnail = thumbnail
  if (!Object.keys(payload).length) return undefined
  return JSON.stringify(payload)
}

export function parseVideoCover(extra?: string): string | undefined {
  if (!extra) return undefined
  try {
    const parsed = JSON.parse(extra)
    const url = parsed?.thumbnail ?? parsed?.cover
    return typeof url === 'string' && url.trim() ? url : undefined
  } catch {
    return undefined
  }
}

export function parseMediaExtra(extra?: string): { width: number; height: number } | null {
  if (!extra) return null
  try {
    const parsed = JSON.parse(extra)
    const width = Number(parsed?.width ?? parsed?.w)
    const height = Number(parsed?.height ?? parsed?.h)
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      return { width, height }
    }
  } catch {
    const match = extra.match(/(\d+(?:\.\d+)?)\s*[x×,]\s*(\d+(?:\.\d+)?)/i)
    if (match) {
      const width = Number(match[1])
      const height = Number(match[2])
      if (width > 0 && height > 0) return { width, height }
    }
  }
  return null
}

/** 同一条消息再次到达时，补上下发的 signature / hash，不把已有密文清掉。 */
export function mergeWsMessage(current: WSMessage, incoming: WSMessage): WSMessage {
  if (!incoming.text) return current
  const content = incoming.text.content || current.text?.content || ''
  const hash = incoming.text.hash || current.text?.hash || ''
  const signature = incoming.text.signature || current.text?.signature || ''
  const mentioned = incoming.text.mentioned || current.text?.mentioned
  if (
    content === (current.text?.content || '') &&
    hash === (current.text?.hash || '') &&
    signature === (current.text?.signature || '') &&
    (mentioned || '') === (current.text?.mentioned || '')
  ) {
    return current
  }
  const text: TextContent = { content }
  if (hash) text.hash = hash
  if (signature) text.signature = signature
  if (mentioned) text.mentioned = mentioned
  return { ...current, text }
}

export function getMessagePreview(message: WSMessage): string {
  if (message.ctype === 'text') return textMessageBody(message.text).trim() || '[文本]'
  if (message.ctype === 'voice') return '[语音]'
  if (message.ctype === 'link') return message.link?.title || '[链接]'
  if (message.ctype === 'file') return message.file?.name ? `[文件] ${message.file.name}` : '[文件]'
  if (message.ctype === 'media') {
    if (message.media?.type === 'video') return '[视频]'
    return '[图片]'
  }
  return '[消息]'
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
  extra?: string
}
