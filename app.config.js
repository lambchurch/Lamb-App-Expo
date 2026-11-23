const { withAppBuildGradle } = require('expo/config-plugins')

const appJson = require('./app.json')

function readEnv(...keys) {
  for (const key of keys) {
    const value = process.env[key]
    if (value) return String(value)
  }
  return ''
}

module.exports = () => {
  const expo = appJson.expo
  const appId = readEnv('EXPO_PUBLIC_GETUI_APPID', 'GETUI_APPID')
  const appKey = readEnv('EXPO_PUBLIC_GETUI_APPKEY', 'GETUI_APPKEY')
  const appSecret = readEnv('EXPO_PUBLIC_GETUI_APPSECRET', 'GETUI_APPSECRET')
  const apsEnvironment =
    process.env.GETUI_APS_ENV ||
    (process.env.EAS_BUILD_PROFILE === 'production' ? 'production' : 'development')

  const vendors = {
    huaweiAppId: readEnv('GETUI_HUAWEI_APPID'),
    honorAppId: readEnv('GETUI_HONOR_APPID'),
    xiaomiAppId: readEnv('GETUI_XIAOMI_APPID'),
    xiaomiAppKey: readEnv('GETUI_XIAOMI_APPKEY'),
    oppoAppKey: readEnv('GETUI_OPPO_APPKEY'),
    oppoAppSecret: readEnv('GETUI_OPPO_APPSECRET'),
    vivoAppId: readEnv('GETUI_VIVO_APPID'),
    vivoAppKey: readEnv('GETUI_VIVO_APPKEY'),
    meizuAppId: readEnv('GETUI_MEIZU_APPID'),
    meizuAppKey: readEnv('GETUI_MEIZU_APPKEY'),
  }

  const plugins = (expo.plugins || []).map(plugin => {
    if (Array.isArray(plugin) && plugin[0] === 'expo-build-properties') {
      return [
        'expo-build-properties',
        {
          ...plugin[1],
          android: {
            ...(plugin[1]?.android || {}),
            extraMavenRepos: [
              'https://mvn.getui.com/nexus/content/repositories/releases/',
              'https://developer.huawei.com/repo/',
              'https://developer.hihonor.com/repo',
            ],
          },
        },
      ]
    }
    return plugin
  })

  plugins.push(['./plugins/withGetui', { appId, appKey, appSecret, apsEnvironment, vendors }])
  plugins.push('./plugins/withChatImagePaste')
  plugins.push('./plugins/withIncomingShare')
  plugins.push('./plugins/withAndroidFullScreenSplash')
  plugins.push('./plugins/withAndroidAdjustNothing')
  plugins.push(withAndroidVersionName)

  return {
    ...expo,
    ios: {
      ...expo.ios,
      entitlements: {
        ...(expo.ios?.entitlements || {}),
        'aps-environment': apsEnvironment,
      },
      infoPlist: {
        ...(expo.ios?.infoPlist || {}),
        UIBackgroundModes: ['remote-notification'],
        NSMicrophoneUsageDescription:
          expo.ios?.infoPlist?.NSMicrophoneUsageDescription ||
          '用于聊天时录制视频，以及将语音转换成文字',
        NSSpeechRecognitionUsageDescription:
          expo.ios?.infoPlist?.NSSpeechRecognitionUsageDescription || '用于将语音转换成文字发送',
        NSPhotoLibraryAddUsageDescription:
          expo.ios?.infoPlist?.NSPhotoLibraryAddUsageDescription || '用于将聊天图片保存到相册',
        GETUI_APPID: appId,
        GETUI_APPKEY: appKey,
        GETUI_APPSECRET: appSecret,
      },
    },
    android: {
      ...expo.android,
      permissions: [
        ...new Set([
          ...(expo.android?.permissions || []),
          'POST_NOTIFICATIONS',
          'android.permission.POST_NOTIFICATIONS',
          'android.permission.VIBRATE',
          'android.permission.WAKE_LOCK',
        ]),
      ],
    },
    plugins,
    extra: {
      ...expo.extra,
      getui: { appId, appKey, appSecret },
    },
  }
}

function withAndroidVersionName(config) {
  const version = config.version || '1.0.0'
  const versionCode = config.android?.versionCode ?? 1
  const versionName = `${version} (${versionCode})`

  return withAppBuildGradle(config, gradleConfig => {
    if (gradleConfig.modResults.language !== 'groovy') return gradleConfig
    gradleConfig.modResults.contents = gradleConfig.modResults.contents.replace(
      /versionName\s+"[^"]*"/,
      `versionName "${versionName}"`
    )
    return gradleConfig
  })
}
