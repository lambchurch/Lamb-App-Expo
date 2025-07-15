import { CheckBox, Icon } from '@rneui/themed'
import { Fragment, useState } from 'react'
import { Control, useController } from 'react-hook-form'
import { View, Text, Link } from 'react-native'

import DisplayError from './DisplayError'

const CheckBoxField = props => {
  //? Props
  const { label, name, control, errors } = props
  //? Form Hook
  const { field } = useController({ name, control })

  const toggleCheckbox = value => {
    field.onChange(!field.value)
  }

  //? Render(s)
  return (
    <View className="w-full">
      <CheckBox
        title={label}
        checked={field.value}
        onPress={toggleCheckbox}
        iconType="material-community"
        checkedIcon="checkbox-outline"
        uncheckedIcon="checkbox-blank-outline"
        wrapperStyle={{
          marginLeft: -20,
          marginBottom: -17,
        }}
      />
      <DisplayError errors={errors} />
    </View>
  )
}

export default CheckBoxField
