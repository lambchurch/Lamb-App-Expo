/** 界面按固定字号排版，不跟随系统「更大字体」，避免行高和单行文字被裁切。 */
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
            t.jsxExpressionContainer(t.numericLiteral(1))
          )
        )
      },
    },
  }
}
