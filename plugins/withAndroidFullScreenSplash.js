const { AndroidConfig, withAndroidStyles, withDangerousMod } = require('expo/config-plugins')
const fs = require('fs')
const path = require('path')

const FULLSCREEN_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item>
    <bitmap android:gravity="fill" android:src="@drawable/splashscreen_full" />
  </item>
</layer-list>
`

const EMPTY_ICON = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android">
  <solid android:color="@android:color/transparent" />
  <size android:width="1dp" android:height="1dp" />
</shape>
`

function assign(styles, parent, name, value) {
  return AndroidConfig.Styles.assignStylesValue(styles, {
    add: true,
    parent,
    name,
    value,
  })
}

function withAndroidFullScreenSplash(config) {
  config = withDangerousMod(config, [
    'android',
    async cfg => {
      const res = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res')
      const drawable = path.join(res, 'drawable')
      fs.mkdirSync(drawable, { recursive: true })
      fs.mkdirSync(path.join(res, 'drawable-nodpi'), { recursive: true })
      fs.copyFileSync(
        path.join(cfg.modRequest.projectRoot, 'assets/splash.jpg'),
        path.join(res, 'drawable-nodpi/splashscreen_full.jpg')
      )
      fs.writeFileSync(path.join(drawable, 'splashscreen_fullscreen.xml'), FULLSCREEN_DRAWABLE)
      fs.writeFileSync(path.join(drawable, 'splashscreen_empty.xml'), EMPTY_ICON)

      const activity = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...((cfg.android && cfg.android.package) || 'com.psyche2024.connect').split('.'),
        'MainActivity.kt'
      )
      if (fs.existsSync(activity)) {
        const source = fs.readFileSync(activity, 'utf8')
        if (!source.includes('SplashScreenManager.hide()')) {
          fs.writeFileSync(
            activity,
            source.replace(
              'SplashScreenManager.registerOnActivity(this)',
              'SplashScreenManager.registerOnActivity(this)\n    SplashScreenManager.hide()'
            )
          )
        }
      }
      return cfg
    },
  ])

  return withAndroidStyles(config, cfg => {
    const splash = { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' }
    const app = { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }
    let styles = cfg.modResults
    styles = assign(styles, splash, 'android:windowBackground', '@drawable/splashscreen_fullscreen')
    styles = assign(
      styles,
      splash,
      'windowSplashScreenAnimatedIcon',
      '@drawable/splashscreen_empty'
    )
    styles = assign(styles, app, 'android:windowBackground', '@drawable/splashscreen_fullscreen')
    cfg.modResults = styles
    return cfg
  })
}

module.exports = withAndroidFullScreenSplash
