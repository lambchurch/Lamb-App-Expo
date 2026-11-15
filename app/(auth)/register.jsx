import { yupResolver } from '@hookform/resolvers/yup'
import { Link, Stack, useRouter } from 'expo-router'
import md5 from 'md5'
import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { Text, View, ScrollView } from 'react-native'

import { LoginBtn, HandleResponse, TextField, PhoneInputField, CheckBoxField } from '@/components'
import { useAppDispatch } from '@/hooks'
import { useCreateUserMutation, useLoginMutation, userApiSlice } from '@/services'
import { userLogin } from '@/store'
import { registerSchema, screenDefaultOptions } from '@/utils'

export default function RegisterScreen() {
  //? Assets
  const dispatch = useAppDispatch()
  const router = useRouter()

  //? Create User
  const [createUser, { data, isSuccess, isError, isLoading, error }] = useCreateUserMutation()
  const [login, { isLoading: isLoginLoading }] = useLoginMutation()
  const pendingCredentials = useRef(null)

  //? Form Hook
  const {
    handleSubmit,
    formState: { errors: formErrors },
    setFocus,
    control,
  } = useForm({
    resolver: yupResolver(registerSchema),
    defaultValues: {
      userName: '',
      cellPhone: '',
      vcode: '',
      displayName: '',
      // pwd: '123456',
      // email: 'e.udyvneq@cunzqpqd.mp',
      email: '',
      // confirmPassword: '123456',
    },
  })

  //? Focus On Mount
  useEffect(() => {
    setFocus('userName')
  }, [])

  //? Handlers
  const onSubmit = async ({ userName, email, pwd, vcode, cellPhone, displayName }) => {
    if (userName && email && pwd) {
      const encryptedPassword = md5(pwd)
      const phone = String(cellPhone || '').replace(/\s+/g, '')
      pendingCredentials.current = { mobile: phone, password: encryptedPassword }
      await createUser({
        body: {
          userName,
          email,
          pwd: encryptedPassword,
          cellPhone: phone,
          vcode,
          displayName: phone,
        },
      })
    }
  }

  const onSuccess = async () => {
    const creds = pendingCredentials.current
    try {
      if (creds) {
        const loginRes = await login({ body: creds }).unwrap()
        const token = loginRes?.data?.token
        if (token) {
          await dispatch(userLogin(token)).unwrap()
          await dispatch(
            userApiSlice.endpoints.getUserInfo.initiate(undefined, { forceRefetch: true })
          ).unwrap()
        }
      }
    } catch {
      // 自动登录失败不打断注册流程，也不弹出登录提示
    }
    router.push('/invitationCode')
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
          error="注册发生异常"
          message={data?.msg}
          onSuccess={onSuccess}
        />
      )}
      <ScrollView
        className="h-[100%] bg-white pt-5 pb-10"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
      >
        <View className="w-[100vw] px-8  space-y-5">
          <Text className="text-3xl text-center font-semibold">账号注册</Text>
          <View className="space-y-2 -mb-10">
            <TextField
              errors={formErrors.userName}
              placeholder="请输入用户名"
              name="userName"
              control={control}
            />
            <PhoneInputField
              errors={formErrors.cellPhone}
              placeholder="请输入手机号码"
              name="cellPhone"
              control={control}
            />
            {/* <TextField
              errors={formErrors.displayName}
              placeholder="请输入昵称"
              name="displayName"
              control={control}
            /> */}
            <TextField
              errors={formErrors.email}
              placeholder="请输入邮箱"
              name="email"
              control={control}
            />
            <TextField
              errors={formErrors.vcode}
              placeholder="请输入验证码"
              name="vcode"
              control={control}
            />

            <TextField
              errors={formErrors.pwd}
              secureTextEntry
              placeholder="请输入密码"
              name="pwd"
              control={control}
            />
            <TextField
              errors={formErrors.confirmPassword}
              secureTextEntry
              placeholder="再次确认密码"
              name="confirmPassword"
              control={control}
            />
            <LoginBtn isLoading={isLoading || isLoginLoading} onPress={handleSubmit(onSubmit)}>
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
          <View className="w-full  flex justify-center items-center mb-5 h-14">
            <Link replace href="/login" className="text-[#1677FF] text-lg">
              已有账号
            </Link>
          </View>
        </View>
      </ScrollView>
    </>
  )
}
