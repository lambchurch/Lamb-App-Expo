import React, { useState } from 'react'
import { useController } from 'react-hook-form'
import { View, StyleSheet, Text } from 'react-native'
import PhoneInput from 'react-native-international-phone-number'

import DisplayError from './DisplayError'

export default function PhoneInputField(props) {
  const [selectedCountry, setSelectedCountry] = useState('CN')
  //? Props
  const { label, errors, name, control, placeholder } = props

  //? Form Hook
  const { field } = useController({ name, control, rules: { required: true } })
  //? Handlers
  const onChangeHandler = value => {
    const inputValue = value
    field.onChange(inputValue)
  }
  const handleSelectedCountry = country => {
    setSelectedCountry(country)
  }

  return (
    <View className="w-full">
      {label && <Text className="text-xs text-gray-700 ">{label}</Text>}
      <PhoneInput
        value={field?.value}
        placeholder={placeholder}
        placeholderTextColor="#9CA3AF"
        onChangePhoneNumber={onChangeHandler}
        defaultCountry="CN"
        selectedCountry={selectedCountry}
        phoneInputStyles={styles}
        onChangeSelectedCountry={handleSelectedCountry}
      />
      <DisplayError errors={errors} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(217,217,217,0.3)',
    height: 54,
    borderRadius: 14,
    borderWidth: 0,
  },
  flagContainer: {
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
    backgroundColor: 'transparent',
    justifyContent: 'center',
  },
  input: {
    color: '#111111',
  },
  caretColor: '#111111',
})
