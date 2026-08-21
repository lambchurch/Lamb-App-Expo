// utils/pinyin.ts
import pinyin from 'pinyin'

export const getFirstLetter = (str: string): string => {
  if (!str) return '#'

  const firstChar = str.charAt(0)

  // 英文字母
  if (/[a-zA-Z]/.test(firstChar)) {
    return firstChar.toUpperCase()
  }

  // 数字
  if (/[0-9]/.test(firstChar)) {
    return '#'
  }

  // 中文字符
  try {
    const py = pinyin(firstChar, { style: pinyin.STYLE_FIRST_LETTER })
    return py[0][0].toUpperCase()
  } catch (error) {
    return '#'
  }
}
