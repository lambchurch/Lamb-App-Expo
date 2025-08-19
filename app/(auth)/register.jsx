import { yupResolver } from '@hookform/resolvers/yup'
import { Link, Stack, useRouter } from 'expo-router'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Text, View, Image } from 'react-native'

import {
  LoginBtn,
  Button,
  HandleResponse,
  Logo,
  TextField,
  PhoneInputField,
  CheckBoxField,
  RouterbackButton,
} from '@/components'
import { useAppDispatch } from '@/hooks'
import { useCreateUserMutation } from '@/services'
import { userLogin } from '@/store'
import { registerSchema, screenDefaultOptions } from '@/utils'

export default function RegisterScreen() {
  //? Assets
  const dispatch = useAppDispatch()
  const router = useRouter()

  //? Create User
  const [createUser, { data, isSuccess, isError, isLoading, error }] = useCreateUserMutation()

  //? Form Hook
  const {
    handleSubmit,
    formState: { errors: formErrors },
    setFocus,
    control,
  } = useForm({
    resolver: yupResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  })

  //? Focus On Mount
  useEffect(() => {
    setFocus('name')
  }, [])

  //? Handlers
  const onSubmit = ({ name, email, password }) => {
    if (name && email && password) {
      createUser({
        body: { name, email, password },
      })
    }
  }

  const onSuccess = () => {
    dispatch(userLogin(data.data.token))
    router.back()
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenDefaultOptions,
        }}
      />
      {/*  Handle Login Response */}
      {(isSuccess || isError) && (
        <HandleResponse
          isError={isError}
          isSuccess={isSuccess}
          error={error?.data?.message || '发生异常'}
          message={data?.message}
          onSuccess={onSuccess}
        />
      )}
      <View className="h-[100%]  bg-white pt-5">
        <View className="w-[100vw] px-8  space-y-11">
          {/* <Logo className="mx-auto w-40 h-16" /> */}
          <Text className="text-3xl text-center font-semibold">账号注册</Text>
          <View className="space-y-2 -mb-10">
            <PhoneInputField
              errors={formErrors.mobile}
              placeholder="请输入手机号码"
              name="mobile"
              control={control}
            />
            <TextField
              errors={formErrors.username}
              placeholder="请输入验证码"
              name="username"
              control={control}
            />
            <TextField
              errors={formErrors.password}
              secureTextEntry
              placeholder="请输入密码"
              name="password"
              control={control}
            />
            <TextField
              errors={formErrors.confirmPassword}
              secureTextEntry
              placeholder="再次确认密码"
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
            <Link replace href="/login" className="text-[#1677FF] text-lg">
              已有账号
            </Link>
          </View>
        </View>
      </View>
    </>
  )
}
