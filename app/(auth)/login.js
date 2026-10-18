import { yupResolver } from '@hookform/resolvers/yup'
import { Link, Stack, useRouter } from 'expo-router'
import md5 from 'md5'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Image } from 'expo-image'
import { Text, View, Platform } from 'react-native'

import {
  LoginBtn,
  Button,
  HandleResponse,
  TextField,
  PhoneInputField,
  CheckBoxField,
  RouterbackButton,
} from '@/components'
import { useAppDispatch } from '@/hooks'
import { useLoginMutation } from '@/services'
import { userLogin } from '@/store'
import { logInSchema, screenDefaultOptions, screenOptionsNoTitle } from '@/utils'
import WebSocketService from '@/services/websocket.service'
export default function LoginScreen() {
  //? Assets
  const dispatch = useAppDispatch()
  const router = useRouter()
  //? Login User
  const [login, { data, isSuccess, isError, isLoading, error }] = useLoginMutation()

  //? Form Hook
  const {
    handleSubmit,
    formState: { errors: formErrors },
    setFocus,
    control,
  } = useForm({
    resolver: yupResolver(logInSchema),
    defaultValues: { mobile: '', password: '', isAgree: false },
  })

  //? Focus On Mount
  useEffect(() => {
    setFocus('moblie')
  }, [])

  //? Handlers
  const onSubmit = ({ mobile, password, isAgree }) => {
    const encryptedPassword = md5(password)
    if (mobile && password) {
      login({
        body: { mobile, password: encryptedPassword },
      })
    }
  }

  const onSuccess = () => {
    if (data.code == 20000) {
      dispatch(userLogin(data.data.token))
      router.replace('/message')
      const ws = WebSocketService.getInstance()
      ws.connect(data.data.token)
    }
  }
  const screenOptions = screenOptionsNoTitle

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptions,
        }}
      />
      {/*  Handle Login Response */}
      {(isSuccess || isError) && (
        <HandleResponse
          isError={isError}
          isSuccess={isSuccess}
          error={error?.data?.msg || '发生异常'}
          message="登录成功"
          onSuccess={onSuccess}
        />
      )}
      <View className="h-[100%]  bg-white pt-5">
        <View className="w-[100vw] px-8  space-y-11">
          <Text className="text-3xl text-center font-semibold">密码登录</Text>
          <View className="space-y-2 -mb-10">
            {/* <PhoneInputField
              errors={formErrors.mobile}
              placeholder="请输入手机号码"
              name="mobile"
              control={control}
            /> */}
            <TextField
              errors={formErrors.mobile}
              placeholder="请输入手机号码"
              name="mobile"
              control={control}
              keyboardType={Platform.OS === 'ios' ? 'ascii-capable' : 'visible-password'}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              textContentType="telephoneNumber"
            />

            <TextField
              errors={formErrors.password}
              secureTextEntry
              placeholder="请输入密码"
              name="password"
              control={control}
            />
            <LoginBtn isLoading={isLoading} onPress={handleSubmit(onSubmit)}>
              完成
            </LoginBtn>
            <View className="pt-2">
              <CheckBoxField errors={formErrors.isAgree} name="isAgree" control={control} />
              <Text
                className="mr-2 text-black/60 text-xs mt-1 absolute"
                style={{ top: 6, left: 20 }}
              >
                我已阅读并同意羊光的
                <Link href="/user-agreement" className="text-blue-500">
                  《用户协议》
                </Link>
                和
                <Link href="/privacy-policy" className="text-blue-500">
                  《隐私政策》
                </Link>
              </Text>
            </View>
          </View>
          <View className="w-full  flex justify-center items-center">
            <Link href="/register" className="text-[#1677FF] text-lg">
              注册账号
            </Link>
          </View>
          <View className="w-full  flex justify-center items-center">
            <Button
              className="w-50 bg-transparent border-[#000]/5 border-2 h-14 px-6"
              onPress={() => {
                router.push('/verificationlogin')
              }}
            >
              <View className="flex-row justify-center items-center">
                <Image
                  source={require('@/assets/images/iphone.png')} // 静态资源路径
                  style={{ width: 36, height: 36 }}
                  className="inline-block"
                />
                <Text className="text-[#848484] text-lg ml-4">验证码登陆</Text>
              </View>
            </Button>
          </View>
        </View>
      </View>
    </>
  )
}
