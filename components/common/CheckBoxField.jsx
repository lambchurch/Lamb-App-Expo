// import { CheckBox, Icon } from '@rneui/themed'
import { Fragment, useState } from 'react'
import { Control, useController } from 'react-hook-form'
import { View, Text, Link } from 'react-native'

import DisplayError from './DisplayError'

import Checkbox from '@/components/Checkbox'

export default function CheckBoxField(props) {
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
      {/* <CheckBox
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
      /> */}
      <Checkbox
        text={label}
        isChecked={field.value}
        size={12}
        fillColor="#F4F4F4"
        unfillColor="#F4F4F4"
        disableBuiltInState
        onPress={() => {
          toggleCheckbox()
        }}
      />
      {'errors' in props && <DisplayError errors={errors} />}
    </View>
  )
}
