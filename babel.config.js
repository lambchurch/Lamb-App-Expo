module.exports = function (api) {
  api.cache.using(() => process.env.EXPO_PUBLIC_BASE_URL)
  return {
    presets: ['babel-preset-expo'],
    plugins: ['./babel/limitFontScaling', 'nativewind/babel', 'react-native-reanimated/plugin'],
  }
}
