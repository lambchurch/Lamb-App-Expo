import { decryptText, encryptText } from '@/services/text-cipher'
import { TextContent, WSMessage } from '@/types/message'

/** 上一条文本消息。没有 signature 时不再往前找，用来兼容旧数据。 */
function previousTextSignature(messages: WSMessage[]) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const item = messages[i]
    if (item?.ctype !== 'text') continue
    return item.text?.signature?.trim() || ''
  }
  return ''
}

/**
 * 发送文本：不带 signature。
 * content 是上一条 signature 解密出的内容；没有 signature 时用输入框原文。
 * hash 是输入框原文的密文。mentioned 有值才带上。
 */
export function buildOutgoingText(
  messages: WSMessage[],
  plain: string,
  mentioned?: string
): TextContent {
  const real = plain.trim()
  const hash = encryptText(real) || ''
  let content = real
  if (hash) {
    const signature = previousTextSignature(messages)
    const cover = signature ? decryptText(signature) : null
    if (cover) content = cover
  }
  const text: TextContent = { content, hash }
  if (mentioned) text.mentioned = mentioned
  return text
}
