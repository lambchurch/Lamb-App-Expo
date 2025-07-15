import { Stack } from 'expo-router'
import { View, Text, ScrollView } from 'react-native'

import { Paragraph, RouterbackButton } from '@/components'
import { screenDefaultOptions } from '@/utils'

export default function UserAgreement() {
  return (
    <>
      <Stack.Screen
        options={{
          ...screenDefaultOptions,
        }}
      />
      <Text className="text-3xl text-left font-semibold bg-white px-6 pt-5">用户协议</Text>
      <ScrollView className="h-[100%] bg-white pt-5 px-6">
        <Paragraph bold>一、接受条款</Paragraph>
        <Paragraph>
          欢迎使用本应用程序（以下简称“本App”）。在您使用本App之前，请仔细阅读以下条款
        </Paragraph>

        <Paragraph bold>二、服务内容</Paragraph>
        <Paragraph>
          本App由【公司名称】提供，旨在为用户提供【具体服务描述，例如：在线学习、社交互动、商品购买等】服务。我们保留随时变更、中断或终止部分或全部服务的权利
        </Paragraph>
        <Paragraph bold>三、用户行为规范</Paragraph>
        <Paragraph>您不得利用本App进行任何违法、违规、侵犯他人权益的行为。</Paragraph>
        <Paragraph>不得传播任何虚假、骚扰性、侮辱性或具有不良意图的信息。</Paragraph>
        <Paragraph>不得擅自修改、反编译、逆向工程本App或其相关系统。</Paragraph>
        <Paragraph> 您应对您在本App中发布的内容承担法律责任。</Paragraph>
        <Paragraph bold> 四、隐私政策</Paragraph>
        <Paragraph>
          我们非常重视您的隐私保护。请您查阅《隐私政策》以了解我们如何收集、使用和保护您的个人信息。继续使用本App即表示您接受我们的隐私政策。。
        </Paragraph>
      </ScrollView>
    </>
  )
}
