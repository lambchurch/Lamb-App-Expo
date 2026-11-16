const { withAndroidManifest } = require('@expo/config-plugins')

// 聊天输入框用键盘高度自己垫高。adjustPan 会在回到前台时再把窗口顶一次。
module.exports = function withAndroidAdjustNothing(config) {
  return withAndroidManifest(config, config => {
    const activities = config.modResults.manifest.application?.[0]?.activity ?? []
    for (const activity of activities) {
      const name = activity.$?.['android:name'] ?? ''
      if (name === '.MainActivity' || name.endsWith('.MainActivity')) {
        activity.$['android:windowSoftInputMode'] = 'adjustNothing'
      }
    }
    return config
  })
}
