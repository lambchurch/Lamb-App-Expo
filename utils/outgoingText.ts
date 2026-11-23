import { decryptText, encryptText } from '@/services/text-cipher'
import { TextContent } from '@/types/message'

/** 用这个会话记下的最后一条文字 signature。没有密钥或解不开时，content 仍是输入框原文。 */
export function buildOutgoingText(
  plain: string,
  previousSignature?: string,
  mentioned?: string
): TextContent {
  const real = plain.trim()
  const text: TextContent = { content: real }
  if (mentioned) text.mentioned = mentioned
  const hash = encryptText(real)
  if (!hash) return text
  const cover = previousSignature?.trim() ? decryptText(previousSignature) : null
  if (cover) text.content = cover
  text.hash = hash
  return text
}
