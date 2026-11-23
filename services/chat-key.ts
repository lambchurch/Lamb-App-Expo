/** 生成对话 key：私聊 `member_小id_大id`，群聊 `group_id`。 */
export function getChatKey(
  dtype: string,
  destinationId: number | string,
  sourceId?: number | string
): string {
  if (dtype === 'member' && sourceId !== undefined) {
    const ids = [Number(destinationId), Number(sourceId)].sort((a, b) => a - b)
    return `member_${ids[0]}_${ids[1]}`
  }
  return `${dtype}_${destinationId}`
}
