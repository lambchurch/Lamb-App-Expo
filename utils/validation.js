import * as Yup from 'yup'

export const logInSchema = Yup.object().shape({
  // email: Yup.string().required('账户邮箱必填').email('请输入正确邮箱'),
  mobile: Yup.string().required('请输入手机号码'),
  password: Yup.string().required('请输入登录密码').min(6, '密码长度最小6位'),
  rememberPassword: Yup.boolean(),
  isAgree: Yup.boolean().oneOf([true], '必须同意用户协议和隐私政策'),
})

export const registerSchema = Yup.object().shape({
  userName: Yup.string().required('请输入账户名称').min(3, '账户名称最小三位'),
  email: Yup.string().required('账户邮箱必填').email('请输入正确邮箱'),
  vcode: Yup.string().required('请输入验证码'),
  cellPhone: Yup.string().required('请输入手机号'),
  displayName: Yup.string().trim().required('请输入昵称'),
  pwd: Yup.string().required('请输入登录密码').min(6, '密码长度最小6位'),
  confirmPassword: Yup.string()
    .required('请再次输入确认密码')
    .oneOf([Yup.ref('pwd'), null], '确认密码有误'),
  isAgree: Yup.boolean().oneOf([true], '必须同意用户协议和隐私政策'),
})

const newPasswordRule = Yup.string()
  .required('请输入新密码')
  .min(6, '密码长度为6-20位')
  .max(20, '密码长度为6-20位')
  .matches(/^\S+$/, '密码不能包含空格')

export const modifyPasswordSchema = Yup.object().shape({
  oldPassword: Yup.string().required('请输入原密码').min(6, '密码长度最小6位'),
  newPassword: newPasswordRule.test(
    'not-same',
    '新密码不能与原密码相同',
    (value, context) => !value || value !== context.parent.oldPassword
  ),
  confirmPassword: Yup.string()
    .required('请再次输入新密码')
    .oneOf([Yup.ref('newPassword')], '两次输入的新密码不一致'),
})

export const categorySchema = Yup.object().shape({
  name: Yup.string().required('类别名称不能为空'),
  slug: Yup.string().required('路径名不能为空'),
  image: Yup.string()
    .required('输入图片地址')
    .url('无效的图像地址')
    .matches(/\.(gif|jpe?g|png|webp)$/i, '图像地址必须是有效的图像URL'),
})

export const bannerSchema = Yup.object().shape({
  title: Yup.string().required('名称不能为空'),
  image: Yup.object().shape({
    url: Yup.string()
      .required('请输入图片地址')
      .url('地址无效')
      .matches(/\.(gif|jpe?g|png|webp)$/i, '图像地址必须是有效的图像URL'),
  }),
})

export const sliderSchema = Yup.object().shape({
  title: Yup.string().required('名称不能为空'),
  image: Yup.object().shape({
    url: Yup.string()
      .required('请输入图片地址')
      .url('地址无效')
      .matches(/\.(gif|jpe?g|png|webp)$/i, '图像地址必须是有效的图像URL'),
  }),
})

export const reviewSchema = Yup.object().shape({
  title: Yup.string().required('评价标题不能为空').min(4, '评价标题不得少于4个字符'),
  comment: Yup.string().required('评价文字不能为空').min(4, '评价文字不应少于 4 个字符'),
})

export const addressSchema = Yup.object().shape({
  province: Yup.object().shape({
    name: Yup.string().required('请选择您居住的省份'),
  }),
  city: Yup.object().shape({
    name: Yup.string().required('请选择您的居住的城市'),
  }),
  area: Yup.object().shape({
    name: Yup.string().required('请选择您的居住的区县'),
  }),
  street: Yup.string().required('街道名称不能为空'),
  postalCode: Yup.string().required('请输入您的邮政编码'),
})

export const nameSchema = Yup.object().shape({
  name: Yup.string().required('必须登记姓名').min(3, '名字必须超过 3 个字符'),
})

export const mobileSchema = Yup.object().shape({
  mobile: Yup.string()
    .required('手机号码必须注册')
    .min(11, '手机号码必须为 11 位数字')
    .max(11, '手机号码必须为 11 位数字'),
})
