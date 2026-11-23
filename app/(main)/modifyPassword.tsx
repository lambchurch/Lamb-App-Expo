import { yupResolver } from '@hookform/resolvers/yup'
import { Stack, useRouter } from 'expo-router'
import md5 from 'md5'
import { useForm } from 'react-hook-form'
import { Text, View } from 'react-native'

import { HandleResponse, LoginBtn, TextField } from '@/components'
import { useModifyPasswordMutation } from '@/services'
import { modifyPasswordSchema, screenDefaultOptions } from '@/utils'

type ModifyPasswordForm = {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

export default function ModifyPasswordScreen() {
  const router = useRouter()
  const [modifyPassword, { data, isSuccess, isError, isLoading, error }] =
    useModifyPasswordMutation()

  const {
    handleSubmit,
    formState: { errors: formErrors },
    control,
  } = useForm<ModifyPasswordForm>({
    resolver: yupResolver(modifyPasswordSchema),
    defaultValues: { oldPassword: '', newPassword: '', confirmPassword: '' },
  })

  const onSubmit = ({ oldPassword, newPassword }: ModifyPasswordForm) => {
    modifyPassword({
      password: md5(oldPassword),
      newPassword: md5(newPassword),
    })
  }

  const onSuccess = () => {
    if (data?.code === 20000) {
      router.back()
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenDefaultOptions,
        }}
      />
      {(isSuccess || isError) && (
        <HandleResponse
          isError={isError}
          isSuccess={isSuccess}
          error={error?.data?.msg || '修改密码失败'}
          message="密码修改成功"
          onSuccess={onSuccess}
        />
      )}
      <View className="h-[100%]  bg-white pt-5">
        <View className="w-[100vw] px-8  space-y-11">
          <Text className="text-3xl text-center font-semibold">修改密码</Text>
          <View className="space-y-2 -mb-10">
            <TextField
              errors={formErrors.oldPassword}
              secureTextEntry
              placeholder="请输入原密码"
              name="oldPassword"
              control={control}
            />
            <TextField
              errors={formErrors.newPassword}
              secureTextEntry
              placeholder="请输入新密码"
              name="newPassword"
              control={control}
            />
            <TextField
              errors={formErrors.confirmPassword}
              secureTextEntry
              placeholder="请再次输入新密码"
              name="confirmPassword"
              control={control}
            />
            <Text className="text-xs text-black/50 mt-2">新密码须为6-20位</Text>
            <LoginBtn isLoading={isLoading} onPress={handleSubmit(onSubmit)}>
              完成
            </LoginBtn>
          </View>
        </View>
      </View>
    </>
  )
}
