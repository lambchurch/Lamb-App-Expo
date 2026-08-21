import { StyleSheet, TextStyle, ViewStyle } from 'react-native'

interface CheckboxStyles {
  textStyle: (checked: boolean) => TextStyle
  iconContainer: (
    size: number,
    checked: boolean,
    fillColor: string,
    unfillColor: string
  ) => ViewStyle
  innerIconContainer: (size: number, fillColor: string) => ViewStyle
}

const funStyles: CheckboxStyles = {
  textStyle: (checked: boolean) => ({
    fontSize: 16,
    color: '#757575',
    textDecorationLine: checked ? 'none' : 'none',
  }),
  iconContainer: (size: number, checked: boolean, fillColor: string, unfillColor: string) => ({
    width: size,
    height: size,
    // borderRadius: 999,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: checked ? fillColor : unfillColor,
    backgroundColor: checked ? fillColor : unfillColor,
    alignItems: 'center',
    justifyContent: 'center',
  }),
  innerIconContainer: (size: number, fillColor: string) => ({
    width: size,
    height: size,
    borderWidth: 1,
    borderColor: fillColor,
    // borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  }),
}

export default StyleSheet.create({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  iconImageStyle: {
    width: 10,
    height: 10,
  },
  textContainer: {
    marginLeft: 10,
  },
})

export { funStyles }
