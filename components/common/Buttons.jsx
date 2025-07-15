import { Text, TouchableOpacity } from 'react-native'

import Loading from '../loading/Loading'

export const Button = props => {
  //? Props
  const {
    isLoading = false,
    children,
    className = '',
    isRounded = false,
    textClassName = '',
    ...restPropps
  } = props

  //? Render
  return (
    <TouchableOpacity
      disabled={isLoading}
      className={`py-3 px-8 flex items-center outline-none rounded-2xl active:scale-[.98] bg-[#1A77F2] button ${isRounded ? 'rounded-4xl' : ''} ${className}
    `}
      {...restPropps}
    >
      {isLoading ? <Loading /> : <Text className={`text-white ${textClassName}`}>{children}</Text>}
    </TouchableOpacity>
  )
}

export const LoginBtn = ({ children, ...restPropps }) => (
  <Button className="mx-auto  w-full bg-[#ADB5BD]/30 " textClassName="text-black" {...restPropps}>
    {children}
  </Button>
)

export const SubmitModalBtn = ({ children, ...restPropps }) => (
  <Button className="w-full max-w-xl mx-auto rounded-md btn lg:w-64 lg:ml-0" {...restPropps}>
    {children}
  </Button>
)
