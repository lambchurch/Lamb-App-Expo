import { Text } from 'react-native'

import { RouterbackButton, headerBackButtonItems } from '@/components/index'

function HeaderTitle({ children, tintColor }) {
  return (
    <Text
      numberOfLines={1}
      maxFontSizeMultiplier={1.6}
      style={{
        fontSize: 20,
        fontWeight: '700',
        color: tintColor || '#000',
        textAlign: 'center',
      }}
    >
      {children}
    </Text>
  )
}

/** iOS 26 导航栏自定义按钮去掉玻璃底 */
export function plainHeaderItems(element) {
  return [
    {
      type: 'custom',
      hidesSharedBackground: true,
      element,
    },
  ]
}

export const screenDefaultOptions = {
  title: '',
  headerBackVisible: false,
  headerTintColor: '#000',
  headerShadowVisible: false,
  headerLeft: () => <RouterbackButton />,
  unstable_headerLeftItems: () => headerBackButtonItems(true),
}
export const screenOptionsNoTitle = {
  title: '',
  headerBackVisible: false,
  headerTintColor: '#000',
  headerShadowVisible: false,
}
export const screenOptionsHasTitle = {
  headerTintColor: '#000',
  headerBackVisible: false,
  headerShadowVisible: false,
  headerTitleAlign: 'center',
  headerTitle: HeaderTitle,
  headerTitleStyle: {
    fontWeight: 'bold', // 字重
    fontSize: 20, // 字号
  },
}
export const screenOptionsHasTitleBack = {
  headerTintColor: '#000',
  headerBackVisible: false,
  headerShadowVisible: false,
  headerTitleAlign: 'center',
  headerTitle: HeaderTitle,
  headerTitleStyle: {
    fontWeight: 'bold', // 字重
    fontSize: 20, // 字号
  },
  headerLeft: () => <RouterbackButton isText={false} />,
  unstable_headerLeftItems: () => headerBackButtonItems(false),
}
