const {
  withAndroidManifest,
  withDangerousMod,
  withEntitlementsPlist,
  withXcodeProject,
} = require('@expo/config-plugins')
const fs = require('fs')
const path = require('path')

const APP_GROUP = 'group.com.psyche2024.connect'
const SEND = 'android.intent.action.SEND'
const SEND_MULTIPLE = 'android.intent.action.SEND_MULTIPLE'

function withIncomingShare(config) {
  config = withEntitlementsPlist(config, cfg => {
    const groups = cfg.modResults['com.apple.security.application-groups'] || []
    if (!groups.includes(APP_GROUP)) groups.push(APP_GROUP)
    cfg.modResults['com.apple.security.application-groups'] = groups
    return cfg
  })

  config = withAndroidManifest(config, cfg => {
    const application = cfg.modResults.manifest.application?.[0]
    const activity = application?.activity?.find(item => item.$['android:name'] === '.MainActivity')
    if (!activity) return cfg
    activity['intent-filter'] = activity['intent-filter'] || []
    for (const action of [SEND, SEND_MULTIPLE]) {
      const exists = activity['intent-filter'].some(filter =>
        (filter.action || []).some(item => item.$['android:name'] === action)
      )
      if (exists) continue
      activity['intent-filter'].push({
        action: [{ $: { 'android:name': action } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:mimeType': '*/*' } }],
      })
    }
    return cfg
  })

  config = withDangerousMod(config, [
    'android',
    async cfg => {
      const pkg = (cfg.android && cfg.android.package) || 'com.psyche2024.connect'
      const javaDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...pkg.split('.')
      )
      fs.mkdirSync(javaDir, { recursive: true })
      for (const file of ['IncomingShareModule.kt', 'IncomingSharePackage.kt']) {
        fs.copyFileSync(path.join(__dirname, 'android', file), path.join(javaDir, file))
      }
      const main = path.join(javaDir, 'MainApplication.kt')
      if (fs.existsSync(main)) {
        const source = fs.readFileSync(main, 'utf8')
        if (!source.includes('IncomingSharePackage()')) {
          fs.writeFileSync(
            main,
            source.replace(
              'PackageList(this).packages.apply {',
              'PackageList(this).packages.apply {\n          add(IncomingSharePackage())'
            )
          )
        }
      }
      const activity = path.join(javaDir, 'MainActivity.kt')
      if (fs.existsSync(activity)) {
        let source = fs.readFileSync(activity, 'utf8')
        if (!source.includes('IncomingShareModule.deliver')) {
          if (!source.includes('import android.content.Intent')) {
            source = source.replace(
              'import android.os.Build',
              'import android.content.Intent\nimport android.os.Build'
            )
          }
          source = source.replace(
            'super.onCreate(null)',
            'IncomingShareModule.deliver(this, intent)\n    super.onCreate(null)'
          )
          source = source.replace(
            'override fun getMainComponentName()',
            `override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    IncomingShareModule.deliver(this, intent)
  }

  override fun getMainComponentName()`
          )
          fs.writeFileSync(activity, source)
        }
      }
      return cfg
    },
  ])

  config = withDangerousMod(config, [
    'ios',
    async cfg => {
      const root = cfg.modRequest.platformProjectRoot
      const name = cfg.modRequest.projectName || 'app'
      const appDir = path.join(root, name)
      const extDir = path.join(root, 'ShareExtension')
      fs.mkdirSync(appDir, { recursive: true })
      fs.mkdirSync(extDir, { recursive: true })
      fs.copyFileSync(
        path.join(__dirname, 'ios', 'IncomingShareModule.m'),
        path.join(appDir, 'IncomingShareModule.m')
      )
      for (const file of [
        'ShareViewController.m',
        'ShareExtension-Info.plist',
        'ShareExtension.entitlements',
      ]) {
        fs.copyFileSync(
          path.join(__dirname, 'ios', 'ShareExtension', file),
          path.join(extDir, file)
        )
      }
      return cfg
    },
  ])

  return withXcodeProject(config, cfg => {
    const project = cfg.modResults
    const name = cfg.modRequest.projectName || 'app'
    const bundleId = (cfg.ios && cfg.ios.bundleIdentifier) || 'com.psyche2024.connect'
    const appFile = `${name}/IncomingShareModule.m`
    if (!project.hasFile(appFile)) {
      const appKey = project.findPBXGroupKey({ name }) || project.findPBXGroupKey({ path: name })
      project.addSourceFile(appFile, null, appKey)
    }
    addShareExtension(project, bundleId)
    return cfg
  })
}

function addShareExtension(project, bundleId) {
  const targets = project.pbxNativeTargetSection()
  const exists = Object.keys(targets).some(
    key => !key.endsWith('_comment') && String(targets[key].name || '').includes('ShareExtension')
  )
  if (exists) return

  const target = project.addTarget(
    'ShareExtension',
    'app_extension',
    'ShareExtension',
    `${bundleId}.ShareExtension`
  )
  const mainGroup = mainGroupKey(project)
  const group = project.addPbxGroup([], 'ShareExtension', 'ShareExtension')
  if (mainGroup) project.addToPbxGroup(group.uuid, mainGroup)
  project.addBuildPhase([], 'PBXSourcesBuildPhase', 'Sources', target.uuid)
  project.addSourceFile('ShareViewController.m', { target: target.uuid }, group.uuid)
  project.addFile('ShareExtension-Info.plist', group.uuid)
  project.addFile('ShareExtension.entitlements', group.uuid)

  const settings = {
    INFOPLIST_FILE: '"ShareExtension/ShareExtension-Info.plist"',
    CODE_SIGN_ENTITLEMENTS: '"ShareExtension/ShareExtension.entitlements"',
    CODE_SIGN_STYLE: 'Automatic',
    PRODUCT_BUNDLE_IDENTIFIER: `"${bundleId}.ShareExtension"`,
    IPHONEOS_DEPLOYMENT_TARGET: '"15.1"',
    TARGETED_DEVICE_FAMILY: '"1,2"',
    CLANG_ENABLE_OBJC_ARC: 'YES',
    APPLICATION_EXTENSION_API_ONLY: 'YES',
    GENERATE_INFOPLIST_FILE: 'NO',
    MARKETING_VERSION: '"1.0.1"',
    CURRENT_PROJECT_VERSION: '1',
    SKIP_INSTALL: 'YES',
  }
  const team = readDevelopmentTeam(project, bundleId)
  if (team) settings.DEVELOPMENT_TEAM = team
  applyTargetSettings(project, target, settings)
}

function applyTargetSettings(project, target, settings) {
  const listId = target.pbxNativeTarget.buildConfigurationList
  const list = project.pbxXCConfigurationList()[listId]
  const configs = project.pbxXCBuildConfigurationSection()
  for (const item of list.buildConfigurations) {
    const config = configs[item.value]
    if (!config?.buildSettings) continue
    Object.assign(config.buildSettings, settings)
  }
}

function mainGroupKey(project) {
  const section = project.pbxProjectSection()
  for (const key of Object.keys(section)) {
    if (key.endsWith('_comment')) continue
    return section[key].mainGroup
  }
  return null
}

function readDevelopmentTeam(project, bundleId) {
  const configs = project.pbxXCBuildConfigurationSection()
  for (const key of Object.keys(configs)) {
    if (key.endsWith('_comment')) continue
    const settings = configs[key].buildSettings || {}
    const id = String(settings.PRODUCT_BUNDLE_IDENTIFIER || '')
    if (!id.includes(bundleId) || id.includes('ShareExtension')) continue
    if (settings.DEVELOPMENT_TEAM) return settings.DEVELOPMENT_TEAM
  }
  return null
}

module.exports = withIncomingShare
