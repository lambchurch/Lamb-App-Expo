const {
  withAppDelegate,
  withInfoPlist,
  withEntitlementsPlist,
  withAndroidManifest,
  withProjectBuildGradle,
  withAppBuildGradle,
  withGradleProperties,
  withDangerousMod,
  withXcodeProject,
} = require('@expo/config-plugins')
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode')
const fs = require('fs')
const path = require('path')

const GETUI_MAVEN = 'https://mvn.getui.com/nexus/content/repositories/releases/'
const HUAWEI_MAVEN = 'https://developer.huawei.com/repo/'
const HONOR_MAVEN = 'https://developer.hihonor.com/repo'

function readEnv(...keys) {
  for (const key of keys) {
    const value = process.env[key]
    if (value) return String(value)
  }
  return ''
}

function resolveProps(props = {}) {
  const vendors = props.vendors || {}
  return {
    appId: props.appId || readEnv('EXPO_PUBLIC_GETUI_APPID', 'GETUI_APPID'),
    appKey: props.appKey || readEnv('EXPO_PUBLIC_GETUI_APPKEY', 'GETUI_APPKEY'),
    appSecret: props.appSecret || readEnv('EXPO_PUBLIC_GETUI_APPSECRET', 'GETUI_APPSECRET'),
    apsEnvironment:
      props.apsEnvironment ||
      process.env.GETUI_APS_ENV ||
      (process.env.EAS_BUILD_PROFILE === 'production' ? 'production' : 'development'),
    vendors: {
      huaweiAppId: vendors.huaweiAppId || readEnv('GETUI_HUAWEI_APPID'),
      honorAppId: vendors.honorAppId || readEnv('GETUI_HONOR_APPID'),
      xiaomiAppId: vendors.xiaomiAppId || readEnv('GETUI_XIAOMI_APPID'),
      xiaomiAppKey: vendors.xiaomiAppKey || readEnv('GETUI_XIAOMI_APPKEY'),
      oppoAppKey: vendors.oppoAppKey || readEnv('GETUI_OPPO_APPKEY'),
      oppoAppSecret: vendors.oppoAppSecret || readEnv('GETUI_OPPO_APPSECRET'),
      vivoAppId: vendors.vivoAppId || readEnv('GETUI_VIVO_APPID'),
      vivoAppKey: vendors.vivoAppKey || readEnv('GETUI_VIVO_APPKEY'),
      meizuAppId: vendors.meizuAppId || readEnv('GETUI_MEIZU_APPID'),
      meizuAppKey: vendors.meizuAppKey || readEnv('GETUI_MEIZU_APPKEY'),
    },
  }
}

function hasAnyVendor(vendors) {
  return Object.values(vendors).some(Boolean)
}

function addUsesPermission(androidManifest, name) {
  const manifest = androidManifest.manifest
  manifest['uses-permission'] = manifest['uses-permission'] || []
  const exists = manifest['uses-permission'].some(item => item.$?.['android:name'] === name)
  if (!exists) {
    manifest['uses-permission'].push({ $: { 'android:name': name } })
  }
}

function addMetaData(application, name, value) {
  if (!value) return
  application['meta-data'] = application['meta-data'] || []
  const existing = application['meta-data'].find(item => item.$?.['android:name'] === name)
  if (existing) {
    existing.$['android:value'] = value
    return
  }
  application['meta-data'].push({
    $: { 'android:name': name, 'android:value': value },
  })
}

function removeMetaData(application, name) {
  if (!application['meta-data']) return
  application['meta-data'] = application['meta-data'].filter(
    item => item.$?.['android:name'] !== name
  )
}

function addGetuiQuery(androidManifest) {
  const manifest = androidManifest.manifest
  manifest.queries = manifest.queries || [{}]
  const queries = manifest.queries[0]
  queries.intent = queries.intent || []
  const exists = queries.intent.some(
    item => item.action?.[0]?.$?.['android:name'] === 'com.getui.sdk.action'
  )
  if (!exists) {
    queries.intent.push({
      action: [{ $: { 'android:name': 'com.getui.sdk.action' } }],
    })
  }
}

function withGetuiMaven(config) {
  config = withProjectBuildGradle(config, config => {
    if (config.modResults.language !== 'groovy') return config
    let contents = config.modResults.contents
    const mavenRepos = [
      { tag: 'getui-maven', url: GETUI_MAVEN },
      { tag: 'huawei-maven', url: HUAWEI_MAVEN },
      { tag: 'honor-maven', url: HONOR_MAVEN },
    ]
    for (const repo of mavenRepos) {
      if (contents.includes(repo.url)) continue
      const merged = mergeContents({
        src: contents,
        newSrc: `    maven { url '${repo.url}' }`,
        tag: repo.tag,
        comment: '//',
        anchor: /maven \{ url 'https:\/\/www\.jitpack\.io' \}/,
        offset: 1,
      })
      if (merged.didMerge) contents = merged.contents
    }
    config.modResults.contents = contents
    return config
  })

  return withAppBuildGradle(config, config => {
    if (config.modResults.language !== 'groovy') return config
    let contents = config.modResults.contents
    if (!contents.includes('GETUI_APPID')) {
      const merged = mergeContents({
        src: contents,
        newSrc: `        manifestPlaceholders["GETUI_APPID"] = findProperty("GETUI_APPID") ?: System.getenv("EXPO_PUBLIC_GETUI_APPID") ?: System.getenv("GETUI_APPID") ?: ""
        manifestPlaceholders["GETUI_HUAWEI_APPID"] = findProperty("GETUI_HUAWEI_APPID") ?: System.getenv("GETUI_HUAWEI_APPID") ?: ""
        manifestPlaceholders["GETUI_HONOR_APPID"] = findProperty("GETUI_HONOR_APPID") ?: System.getenv("GETUI_HONOR_APPID") ?: ""
        manifestPlaceholders["GETUI_XIAOMI_APPID"] = findProperty("GETUI_XIAOMI_APPID") ?: System.getenv("GETUI_XIAOMI_APPID") ?: ""
        manifestPlaceholders["GETUI_XIAOMI_APPKEY"] = findProperty("GETUI_XIAOMI_APPKEY") ?: System.getenv("GETUI_XIAOMI_APPKEY") ?: ""
        manifestPlaceholders["GETUI_OPPO_APPKEY"] = findProperty("GETUI_OPPO_APPKEY") ?: System.getenv("GETUI_OPPO_APPKEY") ?: ""
        manifestPlaceholders["GETUI_OPPO_APPSECRET"] = findProperty("GETUI_OPPO_APPSECRET") ?: System.getenv("GETUI_OPPO_APPSECRET") ?: ""
        manifestPlaceholders["GETUI_VIVO_APPID"] = findProperty("GETUI_VIVO_APPID") ?: System.getenv("GETUI_VIVO_APPID") ?: ""
        manifestPlaceholders["GETUI_VIVO_APPKEY"] = findProperty("GETUI_VIVO_APPKEY") ?: System.getenv("GETUI_VIVO_APPKEY") ?: ""
        manifestPlaceholders["GETUI_MEIZU_APPID"] = findProperty("GETUI_MEIZU_APPID") ?: System.getenv("GETUI_MEIZU_APPID") ?: ""
        manifestPlaceholders["GETUI_MEIZU_APPKEY"] = findProperty("GETUI_MEIZU_APPKEY") ?: System.getenv("GETUI_MEIZU_APPKEY") ?: ""
        manifestPlaceholders["HUAWEI_APP_ID"] = "appid=" + (findProperty("GETUI_HUAWEI_APPID") ?: System.getenv("GETUI_HUAWEI_APPID") ?: "")
        manifestPlaceholders["HONOR_APP_ID"] = findProperty("GETUI_HONOR_APPID") ?: System.getenv("GETUI_HONOR_APPID") ?: ""
        manifestPlaceholders["XIAOMI_APP_ID"] = findProperty("GETUI_XIAOMI_APPID") ?: System.getenv("GETUI_XIAOMI_APPID") ?: ""
        manifestPlaceholders["XIAOMI_APP_KEY"] = findProperty("GETUI_XIAOMI_APPKEY") ?: System.getenv("GETUI_XIAOMI_APPKEY") ?: ""
        manifestPlaceholders["OPPO_APP_KEY"] = findProperty("GETUI_OPPO_APPKEY") ?: System.getenv("GETUI_OPPO_APPKEY") ?: ""
        manifestPlaceholders["OPPO_APP_SECRET"] = findProperty("GETUI_OPPO_APPSECRET") ?: System.getenv("GETUI_OPPO_APPSECRET") ?: ""
        manifestPlaceholders["VIVO_APP_ID"] = findProperty("GETUI_VIVO_APPID") ?: System.getenv("GETUI_VIVO_APPID") ?: ""
        manifestPlaceholders["VIVO_APP_KEY"] = findProperty("GETUI_VIVO_APPKEY") ?: System.getenv("GETUI_VIVO_APPKEY") ?: ""
        manifestPlaceholders["MEIZU_APP_ID"] = findProperty("GETUI_MEIZU_APPID") ?: System.getenv("GETUI_MEIZU_APPID") ?: ""
        manifestPlaceholders["MEIZU_APP_KEY"] = findProperty("GETUI_MEIZU_APPKEY") ?: System.getenv("GETUI_MEIZU_APPKEY") ?: ""`,
        tag: 'getui-placeholders',
        comment: '//',
        anchor: /versionName .*/,
        offset: 1,
      })
      if (merged.didMerge) contents = merged.contents
    }

    if (
      contents.includes('GETUI_APPID') &&
      !contents.includes('manifestPlaceholders["HUAWEI_APP_ID"]')
    ) {
      const merged = mergeContents({
        src: contents,
        newSrc: `        manifestPlaceholders["HUAWEI_APP_ID"] = "appid=" + (findProperty("GETUI_HUAWEI_APPID") ?: System.getenv("GETUI_HUAWEI_APPID") ?: "")
        manifestPlaceholders["HONOR_APP_ID"] = findProperty("GETUI_HONOR_APPID") ?: System.getenv("GETUI_HONOR_APPID") ?: ""
        manifestPlaceholders["XIAOMI_APP_ID"] = findProperty("GETUI_XIAOMI_APPID") ?: System.getenv("GETUI_XIAOMI_APPID") ?: ""
        manifestPlaceholders["XIAOMI_APP_KEY"] = findProperty("GETUI_XIAOMI_APPKEY") ?: System.getenv("GETUI_XIAOMI_APPKEY") ?: ""
        manifestPlaceholders["OPPO_APP_KEY"] = findProperty("GETUI_OPPO_APPKEY") ?: System.getenv("GETUI_OPPO_APPKEY") ?: ""
        manifestPlaceholders["OPPO_APP_SECRET"] = findProperty("GETUI_OPPO_APPSECRET") ?: System.getenv("GETUI_OPPO_APPSECRET") ?: ""
        manifestPlaceholders["VIVO_APP_ID"] = findProperty("GETUI_VIVO_APPID") ?: System.getenv("GETUI_VIVO_APPID") ?: ""
        manifestPlaceholders["VIVO_APP_KEY"] = findProperty("GETUI_VIVO_APPKEY") ?: System.getenv("GETUI_VIVO_APPKEY") ?: ""
        manifestPlaceholders["MEIZU_APP_ID"] = findProperty("GETUI_MEIZU_APPID") ?: System.getenv("GETUI_MEIZU_APPID") ?: ""
        manifestPlaceholders["MEIZU_APP_KEY"] = findProperty("GETUI_MEIZU_APPKEY") ?: System.getenv("GETUI_MEIZU_APPKEY") ?: ""`,
        tag: 'getui-vendor-placeholders',
        comment: '//',
        anchor: /manifestPlaceholders\["GETUI_MEIZU_APPKEY"\].*/,
        offset: 1,
      })
      if (merged.didMerge) contents = merged.contents
    }

    if (!contents.includes('com.getui.opt:hwp')) {
      const merged = mergeContents({
        src: contents,
        newSrc: `    def getuiVendorSdks = (findProperty("GETUI_ENABLE_VENDOR_SDKS") ?: System.getenv("GETUI_ENABLE_VENDOR_SDKS") ?: "0") == "1"
    if (getuiVendorSdks) {
        implementation "com.getui.opt:hwp:3.1.2"
        implementation "com.getui.opt:xmp:3.3.3"
        implementation "com.assist-v3:oppo:3.5.0"
        implementation "com.assist-v3:vivo:3.2.0"
        implementation "com.getui.opt:mzp:3.2.4"
        implementation "com.getui.opt:honor:3.6.0"
    }`,
        tag: 'getui-vendor-sdks',
        comment: '//',
        anchor: /dependencies\s*\{/,
        offset: 1,
      })
      if (merged.didMerge) contents = merged.contents
    }

    config.modResults.contents = contents
    return config
  })
}

function ensureReceiver(application, name) {
  application.receiver = application.receiver || []
  const existing = application.receiver.find(item => item.$?.['android:name'] === name)
  if (existing) {
    existing.$['android:exported'] = 'true'
    existing.$['tools:node'] = 'merge'
    return
  }
  application.receiver.push({
    $: {
      'android:name': name,
      'android:exported': 'true',
      'tools:node': 'merge',
    },
  })
}

function withGetuiAndroidManifest(config, props) {
  return withAndroidManifest(config, config => {
    const androidManifest = config.modResults
    addUsesPermission(androidManifest, 'android.permission.POST_NOTIFICATIONS')
    addUsesPermission(androidManifest, 'android.permission.VIBRATE')
    addUsesPermission(androidManifest, 'android.permission.WAKE_LOCK')
    addGetuiQuery(androidManifest)

    const application = androidManifest.manifest.application?.[0]
    if (application) {
      addMetaData(application, 'GETUI_APPID', '${GETUI_APPID}')
      ;[
        'com.huawei.hms.client.appid',
        'com.hihonor.push.app_id',
        'MIPUSH_APPID',
        'MIPUSH_APPKEY',
        'OPPO_APPKEY',
        'OPPO_APPSECRET',
        'com.vivo.push.app_id',
        'com.vivo.push.api_key',
        'MEIZU_APPID',
        'MEIZU_APPKEY',
      ].forEach(name => removeMetaData(application, name))
      if (props?.vendors?.huaweiAppId) {
        ensureReceiver(application, 'com.huawei.hms.support.api.push.PushMsgReceiver')
        ensureReceiver(application, 'com.huawei.hms.support.api.push.PushReceiver')
      }
    }
    return config
  })
}

function withGetuiIosPlist(config, props) {
  config = withInfoPlist(config, config => {
    const modes = new Set(config.modResults.UIBackgroundModes || [])
    modes.add('remote-notification')
    config.modResults.UIBackgroundModes = Array.from(modes)
    config.modResults.GETUI_APPID = props.appId || ''
    config.modResults.GETUI_APPKEY = props.appKey || ''
    config.modResults.GETUI_APPSECRET = props.appSecret || ''
    return config
  })

  return withEntitlementsPlist(config, config => {
    config.modResults['aps-environment'] = props.apsEnvironment
    return config
  })
}

const GETUI_BOOTSTRAP_H = `#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface GetuiBootstrap : NSObject

+ (void)startWithAppId:(NSString *)appId
                appKey:(NSString *)appKey
             appSecret:(NSString *)appSecret
         launchOptions:(nullable NSDictionary *)launchOptions;

@end

NS_ASSUME_NONNULL_END
`

const GETUI_BOOTSTRAP_M = `#import "GetuiBootstrap.h"
#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>
#import <React/RCTBridgeModule.h>

#if __has_include(<GTSDK/GeTuiSdk.h>)
#import <GTSDK/GeTuiSdk.h>
#endif
#if __has_include(<GtSdkRN/RCTGetuiModule.h>)
#import <GtSdkRN/RCTGetuiModule.h>
#elif __has_include("RCTGetuiModule.h")
#import "RCTGetuiModule.h"
#endif

@interface GetuiBootstrap () <RCTBridgeModule>
@end

@implementation GetuiBootstrap

RCT_EXPORT_MODULE();

+ (void)startWithAppId:(NSString *)appId
                appKey:(NSString *)appKey
             appSecret:(NSString *)appSecret
         launchOptions:(NSDictionary *)launchOptions
{
  [GeTuiSdk startSdkWithAppId:appId
                       appKey:appKey
                    appSecret:appSecret
                     delegate:[RCTGetuiModule sharedGetuiModule]
              launchingOptions:launchOptions];
  [GeTuiSdk registerRemoteNotification:(UNAuthorizationOptionSound | UNAuthorizationOptionAlert | UNAuthorizationOptionBadge)];
}

RCT_EXPORT_METHOD(setIconBadge:(nonnull NSNumber *)count)
{
  NSInteger value = MAX(0, count.integerValue);
  dispatch_async(dispatch_get_main_queue(), ^{
    [UIApplication sharedApplication].applicationIconBadgeNumber = value;
    if (@available(iOS 16.0, *)) {
      [[UNUserNotificationCenter currentNotificationCenter]
          setBadgeCount:value
          withCompletionHandler:^(NSError *_Nullable error){
          }];
    }
  });
}

@end
`

function iosProjectName(config) {
  return config.modRequest.projectName || 'app'
}

function withGetuiNativeFiles(config) {
  config = withDangerousMod(config, [
    'ios',
    async config => {
      const dir = path.join(config.modRequest.platformProjectRoot, iosProjectName(config))
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'GetuiBootstrap.h'), GETUI_BOOTSTRAP_H)
      fs.writeFileSync(path.join(dir, 'GetuiBootstrap.m'), GETUI_BOOTSTRAP_M)
      return config
    },
  ])

  return withXcodeProject(config, config => {
    const project = config.modResults
    const name = iosProjectName(config)
    const groupKey = project.findPBXGroupKey({ name }) || project.findPBXGroupKey({ path: name })
    const filePath = `${name}/GetuiBootstrap.m`
    if (!project.hasFile(filePath)) {
      project.addSourceFile(filePath, null, groupKey)
    }
    const headerPath = `${name}/GetuiBootstrap.h`
    if (!project.hasFile(headerPath)) {
      project.addHeaderFile(headerPath, null, groupKey)
    }
    return config
  })
}

function withGetuiBridgingHeader(config) {
  return withDangerousMod(config, [
    'ios',
    async config => {
      const name = iosProjectName(config)
      const headerPath = path.join(
        config.modRequest.platformProjectRoot,
        name,
        `${name}-Bridging-Header.h`
      )
      if (!fs.existsSync(headerPath)) return config
      let contents = fs.readFileSync(headerPath, 'utf8')
      if (!contents.includes('GetuiBootstrap.h')) {
        contents += `
#import "GetuiBootstrap.h"
#import <UserNotifications/UserNotifications.h>
`
        fs.writeFileSync(headerPath, contents)
      }
      return config
    },
  ])
}

const GETUI_STATE = `  fileprivate var getuiStarted = false
  fileprivate var getuiLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?
  fileprivate var getuiDefaultsObserver: NSObjectProtocol?`

const GETUI_START_CALL = `    prepareGetui(launchOptions: launchOptions)`

const GETUI_METHODS = `extension AppDelegate {
  func prepareGetui(launchOptions: [UIApplication.LaunchOptionsKey: Any]?) {
    getuiLaunchOptions = launchOptions
    startGetuiIfAgreed()
    if getuiDefaultsObserver == nil {
      getuiDefaultsObserver = NotificationCenter.default.addObserver(
        forName: UserDefaults.didChangeNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in
        self?.startGetuiIfAgreed()
      }
    }
  }

  func startGetuiIfAgreed() {
    guard !getuiStarted else { return }
    guard UserDefaults.standard.bool(forKey: "GetuiPrivacyAgreed") else { return }
    let appId = Bundle.main.object(forInfoDictionaryKey: "GETUI_APPID") as? String ?? ""
    let appKey = Bundle.main.object(forInfoDictionaryKey: "GETUI_APPKEY") as? String ?? ""
    let appSecret = Bundle.main.object(forInfoDictionaryKey: "GETUI_APPSECRET") as? String ?? ""
    guard !appId.isEmpty, !appKey.isEmpty, !appSecret.isEmpty else {
      NSLog("[Getui] missing AppID/AppKey/AppSecret")
      return
    }
    getuiStarted = true
    GetuiBootstrap.start(
      withAppId: appId,
      appKey: appKey,
      appSecret: appSecret,
      launchOptions: getuiLaunchOptions
    )
  }
}`

function withGetuiAppDelegate(config) {
  return withAppDelegate(config, config => {
    if (config.modResults.language !== 'swift') return config
    let src = config.modResults.contents
    if (!src.includes('import UserNotifications')) {
      src = src.replace(
        'import ReactAppDependencyProvider',
        'import ReactAppDependencyProvider\nimport UserNotifications'
      )
    }

    if (!src.includes('getuiStarted')) {
      const merged = mergeContents({
        src,
        newSrc: GETUI_STATE,
        tag: 'getui-state',
        comment: '//',
        anchor: /var reactNativeFactory: RCTReactNativeFactory\?/,
        offset: 1,
      })
      if (merged.didMerge) src = merged.contents
    }

    if (!src.includes('prepareGetui(launchOptions')) {
      const merged = mergeContents({
        src,
        newSrc: GETUI_START_CALL,
        tag: 'getui-start',
        comment: '//',
        anchor:
          /return super\.application\(application, didFinishLaunchingWithOptions: launchOptions\)/,
        offset: 0,
      })
      if (merged.didMerge) src = merged.contents
    }

    if (!src.includes('func startGetuiIfAgreed()')) {
      const merged = mergeContents({
        src,
        newSrc: GETUI_METHODS,
        tag: 'getui-methods',
        comment: '//',
        anchor: /class ReactNativeDelegate/,
        offset: -1,
      })
      if (merged.didMerge) src = merged.contents
    }

    config.modResults.contents = src
    return config
  })
}

function withGetuiProguard(config) {
  return withDangerousMod(config, [
    'android',
    async config => {
      const proguardPath = path.join(
        config.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      )
      if (!fs.existsSync(proguardPath)) return config
      let contents = fs.readFileSync(proguardPath, 'utf8')
      if (!contents.includes('com.igexin.')) {
        contents += `
# 个推
-dontwarn com.igexin.**
-keep class com.igexin.** { *; }
-keep class com.getui.gtc.** { *; }
-keep class org.apache.thrift.** { *; }
-dontwarn com.huawei.hms.**
-dontwarn com.hihonor.**
-dontwarn com.meizu.**
-dontwarn com.xiaomi.push.**
-keep class com.huawei.hms.** { *; }
-keep class com.hihonor.** { *; }
-keep class com.meizu.** { *; }
-keep class com.xiaomi.** { *; }
`
        fs.writeFileSync(proguardPath, contents)
      }
      return config
    },
  ])
}

module.exports = function withGetui(config, props) {
  const resolved = resolveProps(props)
  config.extra = {
    ...(config.extra || {}),
    getui: {
      appId: resolved.appId,
      appKey: resolved.appKey,
      appSecret: resolved.appSecret,
    },
  }

  config = withGradleProperties(config, config => {
    const next = [
      { type: 'property', key: 'GETUI_APPID', value: resolved.appId },
      {
        type: 'property',
        key: 'GETUI_ENABLE_VENDOR_SDKS',
        value:
          process.env.GETUI_ENABLE_VENDOR_SDKS === '1' || hasAnyVendor(resolved.vendors)
            ? '1'
            : '0',
      },
      { type: 'property', key: 'GETUI_HUAWEI_APPID', value: resolved.vendors.huaweiAppId },
      { type: 'property', key: 'GETUI_HONOR_APPID', value: resolved.vendors.honorAppId },
      { type: 'property', key: 'GETUI_XIAOMI_APPID', value: resolved.vendors.xiaomiAppId },
      { type: 'property', key: 'GETUI_XIAOMI_APPKEY', value: resolved.vendors.xiaomiAppKey },
      { type: 'property', key: 'GETUI_OPPO_APPKEY', value: resolved.vendors.oppoAppKey },
      { type: 'property', key: 'GETUI_OPPO_APPSECRET', value: resolved.vendors.oppoAppSecret },
      { type: 'property', key: 'GETUI_VIVO_APPID', value: resolved.vendors.vivoAppId },
      { type: 'property', key: 'GETUI_VIVO_APPKEY', value: resolved.vendors.vivoAppKey },
      { type: 'property', key: 'GETUI_MEIZU_APPID', value: resolved.vendors.meizuAppId },
      { type: 'property', key: 'GETUI_MEIZU_APPKEY', value: resolved.vendors.meizuAppKey },
    ]
    for (const item of next) {
      const index = config.modResults.findIndex(
        entry => entry.type === 'property' && entry.key === item.key
      )
      if (index >= 0) config.modResults[index] = item
      else config.modResults.push(item)
    }
    return config
  })

  config = withGetuiMaven(config)
  config = withGetuiAndroidManifest(config, resolved)
  config = withGetuiProguard(config)
  config = withGetuiIosPlist(config, resolved)
  config = withGetuiNativeFiles(config)
  config = withGetuiBridgingHeader(config)
  config = withGetuiAppDelegate(config)
  return config
}
