/**
 * 正文字号跟随系统设置放大，方便老年用户。
 * 封顶 1.6 倍：盖住「显示与亮度 › 文字大小」滑杆的最大档，
 * 又避免辅助功能里的超大字号把固定高度的导航栏和输入框撑破。
 * 列表行不要写死 height，用 minHeight + flex + numberOfLines 让行高跟着字号长。
 */
const MAX_FONT_SIZE_MULTIPLIER = 1.6

module.exports = function limitFontScaling({ types: t }) {
  const targets = new Set(['Text', 'TextInput'])

  return {
    name: 'limit-font-scaling',
    visitor: {
      JSXOpeningElement(path) {
        const { name } = path.node
        if (!t.isJSXIdentifier(name) || !targets.has(name.name)) return

        const locked = path.node.attributes.some(
          attr =>
            t.isJSXAttribute(attr) &&
            t.isJSXIdentifier(attr.name) &&
            (attr.name.name === 'allowFontScaling' || attr.name.name === 'maxFontSizeMultiplier')
        )
        if (locked) return

        path.node.attributes.push(
          t.jsxAttribute(
            t.jsxIdentifier('maxFontSizeMultiplier'),
            t.jsxExpressionContainer(t.numericLiteral(MAX_FONT_SIZE_MULTIPLIER))
          )
        )
      },
    },
  }
}
