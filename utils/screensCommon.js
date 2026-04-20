import { RouterbackButton } from '@/components/index'
export const screenDefaultOptions = {
  title: '',
  headerBackVisible: false,
  headerTintColor: '#000',
  headerShadowVisible: false,
  headerLeft: () => <RouterbackButton />,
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
  headerTitleStyle: {
    fontWeight: 'bold', // 字重
    fontSize: 20, // 字号
  },
}
export const screenOptionsHasTitleBack = {
  headerTintColor: '#000',
  headerBackVisible: false,
  headerShadowVisible: false,
  headerTitleStyle: {
    fontWeight: 'bold', // 字重
    fontSize: 20, // 字号
  },
  headerLeft: () => <RouterbackButton isText={false} />,
}
