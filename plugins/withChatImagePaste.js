const { withDangerousMod, withXcodeProject } = require('@expo/config-plugins')
const fs = require('fs')
const path = require('path')

function withChatImagePaste(config) {
  config = withDangerousMod(config, [
    'ios',
    async config => {
      const name = config.modRequest.projectName || 'app'
      const dir = path.join(config.modRequest.platformProjectRoot, name)
      fs.mkdirSync(dir, { recursive: true })
      fs.copyFileSync(
        path.join(__dirname, 'ios', 'ChatImagePasteMenu.m'),
        path.join(dir, 'ChatImagePasteMenu.m')
      )
      return config
    },
  ])

  config = withDangerousMod(config, [
    'android',
    async config => {
      const pkg = (config.android && config.android.package) || 'com.psyche2024.connect'
      const javaDir = path.join(
        config.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...pkg.split('.')
      )
      fs.mkdirSync(javaDir, { recursive: true })
      for (const file of ['ChatImagePasteModule.kt', 'ChatImagePastePackage.kt']) {
        fs.copyFileSync(path.join(__dirname, 'android', file), path.join(javaDir, file))
      }
      const main = path.join(javaDir, 'MainApplication.kt')
      if (fs.existsSync(main)) {
        const source = fs.readFileSync(main, 'utf8')
        if (!source.includes('ChatImagePastePackage()')) {
          fs.writeFileSync(
            main,
            source.replace(
              'PackageList(this).packages.apply {',
              'PackageList(this).packages.apply {\n          add(ChatImagePastePackage())'
            )
          )
        }
      }
      return config
    },
  ])

  return withXcodeProject(config, config => {
    const project = config.modResults
    const name = config.modRequest.projectName || 'app'
    const filePath = `${name}/ChatImagePasteMenu.m`
    if (!project.hasFile(filePath)) {
      const appKey = project.findPBXGroupKey({ name }) || project.findPBXGroupKey({ path: name })
      project.addSourceFile(filePath, null, appKey)
    }
    return config
  })
}

module.exports = withChatImagePaste
