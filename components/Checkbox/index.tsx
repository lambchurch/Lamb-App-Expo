import { Image } from 'expo-image'
import * as React from 'react'
import {
  Text,
  View,
  Animated,
  Pressable,
  ImageSourcePropType,
  TextStyle,
  ViewStyle,
  ImageStyle,
  StyleProp,
  GestureResponderEvent,
} from 'react-native'

import styles, { funStyles } from './Checkbox.style'

const defaultCheckImage = require('./check.png')

interface CheckboxProps {
  isChecked?: boolean
  size?: number
  iconStyle?: StyleProp<ViewStyle>
  iconComponent?: React.ReactNode
  iconImageStyle?: StyleProp<ImageStyle>
  fillColor?: string
  ImageComponent?: React.ComponentType
  unfillColor?: string
  disableBuiltInState?: boolean
  innerIconStyle?: StyleProp<ViewStyle>
  checkIconImageSource?: ImageSourcePropType
  text?: string
  textComponent?: React.ReactNode
  textStyle?: StyleProp<TextStyle>
  textContainerStyle?: StyleProp<ViewStyle>
  disableText?: boolean
  onPress?: (checked: boolean) => void
  style?: StyleProp<ViewStyle>
  bounceEffectIn?: number
  bounceEffectOut?: number
  bounceVelocityIn?: number
  bounceVelocityOut?: number
  bouncinessIn?: number
  bouncinessOut?: number
  TouchableComponent?: React.ComponentType<any>
  useNativeDriver?: boolean
  disabled?: boolean
}

interface CheckboxState {
  checked: boolean
  springValue: Animated.Value
  bounceValue: Animated.Value
}

class Checkbox extends React.Component<CheckboxProps, CheckboxState> {
  constructor(props: CheckboxProps) {
    super(props)
    this.state = {
      checked: false,
      springValue: new Animated.Value(1),
      bounceValue: new Animated.Value(1),
    }
  }

  componentDidMount() {
    this.setState({ checked: this.props.isChecked || false })
  }

  bounceEffect = (value: number, velocity: number, bounciness: number) => {
    const { useNativeDriver = true } = this.props
    Animated.spring(this.state.bounceValue, {
      toValue: value,
      velocity,
      bounciness,
      useNativeDriver,
    }).start()
  }

  renderCheckIcon = () => {
    const { checked } = this.state
    const {
      size = 25,
      iconStyle,
      iconComponent,
      iconImageStyle,
      fillColor = '#ffc484',
      ImageComponent = Image,
      unfillColor = 'transparent',
      disableBuiltInState,
      isChecked = false,
      // innerIconStyle,
      checkIconImageSource = defaultCheckImage,
    } = this.props

    const checkStatus = disableBuiltInState ? isChecked : checked

    return (
      <Animated.View
        style={[
          { transform: [{ scale: this.state.bounceValue }] },
          funStyles.iconContainer(size, checkStatus, fillColor, unfillColor),
          iconStyle,
        ]}
      >
        {/* <View
          style={[
            funStyles.innerIconContainer(size, fillColor, unfillColor),
            innerIconStyle,
          ]}
        > */}
        {iconComponent ||
          (checkStatus && (
            <ImageComponent
              source={checkIconImageSource}
              style={[styles.iconImageStyle, iconImageStyle]}
            />
          ))}
        {/* </View> */}
      </Animated.View>
    )
  }

  renderCheckboxText = () => {
    const {
      text,
      textComponent,
      isChecked = false,
      textStyle,
      textContainerStyle,
      disableBuiltInState,
      disableText = false,
    } = this.props
    const { checked } = this.state
    const checkDisableTextType = typeof disableText === 'undefined'

    return (
      (!disableText || checkDisableTextType) &&
      (textComponent || (
        <View style={[styles.textContainer, textContainerStyle]}>
          <Text style={[funStyles.textStyle(disableBuiltInState ? isChecked : checked), textStyle]}>
            {text}
          </Text>
        </View>
      ))
    )
  }

  handleCheck = (e: GestureResponderEvent) => {
    e.stopPropagation()
    const { disableBuiltInState = false, disabled = false } = this.props
    const { checked } = this.state

    if (disabled) return

    if (!disableBuiltInState) {
      this.setState({ checked: !checked }, () => {
        this.props.onPress && this.props.onPress(this.state.checked)
      })
    } else {
      this.props.onPress && this.props.onPress(this.state.checked)
    }
  }

  render() {
    const {
      style,
      bounceEffectIn = 0.9,
      bounceEffectOut = 1,
      bounceVelocityIn = 0.1,
      bounceVelocityOut = 0.4,
      bouncinessIn = 20,
      bouncinessOut = 20,
      TouchableComponent = Pressable,
      disabled = false,
    } = this.props

    return (
      <TouchableComponent
        {...this.props}
        style={[styles.container, style, disabled && { opacity: 0.5 }]}
        onPressIn={() => {
          if (!disabled) {
            this.bounceEffect(bounceEffectIn, bounceVelocityIn, bouncinessIn)
          }
        }}
        onPressOut={() => {
          if (!disabled) {
            this.bounceEffect(bounceEffectOut, bounceVelocityOut, bouncinessOut)
          }
        }}
        onPress={this.handleCheck}
      >
        {this.renderCheckIcon()}
        {this.renderCheckboxText()}
      </TouchableComponent>
    )
  }
}

export default Checkbox
