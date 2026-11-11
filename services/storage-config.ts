/**
 * 本地存储约定（阶段 0）。
 * 后续 SecureStore / SQLite 只引用这里的常量，不要再散落字符串。
 *
 * chatKey 继续用现有 `getChatKey`（`member_小id_大id` / `group_id`），
 * 见 `store/slices/messages.slice.ts`。
 */
export const AUTH_TOKEN_KEY = 'auth_token'
export const REMEMBERED_LOGIN_KEY = 'remembered_login'
/** 当前登录用户的组织 AES 密钥归属，值是 userId，密钥本身用 `org_aes_key_${userId}` */
export const ORG_AES_KEY_OWNER = 'org_aes_key_owner'
export const ORG_AES_KEY_PREFIX = 'org_aes_key_'
export const CHAT_DB_NAME = 'lamb-chat.db'

/** 有 userId 时按用户分库，避免 A 的聊天残留给 B。`.enc.db` 由 SQLCipher 加密。 */
export function chatDatabaseName(userId?: number | string | null) {
  if (userId == null || userId === '') return CHAT_DB_NAME
  return `lamb-chat-${userId}.enc.db`
}

/** 加密之前的明文库，只用于把会话状态搬进新库后删除 */
export function legacyChatDatabaseName(userId: number | string) {
  return `lamb-chat-${userId}.db`
}
