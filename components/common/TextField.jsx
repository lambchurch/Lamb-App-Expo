import { useController } from 'react-hook-form'
import { Text, TextInput, View } from 'react-native'

import DisplayError from './DisplayError'
export default function TextField(props) {
  //? Props
  const { label, errors, name, type = 'text', control, direction, ...inputProps } = props

  //? Form Hook
  const { field } = useController({ name, control, rules: { required: true } })
  //? Handlers
  const onChangeHandler = value => {
    const inputValue = value

    if (type === 'number' && inputValue.length !== 0) {
      field.onChange(parseInt(inputValue))
    } else {
      field.onChange(inputValue)
    }
  }

  //? Render(s)
  return (
    <View className="w-full">
      {label && <Text className="text-xs text-gray-700 ">{label}</Text>}
      <TextInput
        className="w-full h-14 px-3 py-2.5 transition-colors border-none  rounded-xl outline-none  focus:border-blue-600 leading-none"
        id={name}
        value={field?.value}
        name={field.name}
        onBlur={field.onBlur}
        onChangeText={onChangeHandler}
        ref={field.ref}
        placeholderTextColor="#9CA3AF"
        {...inputProps}
        style={[
          { marginTop: 10, backgroundColor: 'rgba(217,217,217,0.3)', color: '#111111' },
          inputProps.style,
        ]}
      />
      <DisplayError errors={errors} />
    </View>
  )
}
