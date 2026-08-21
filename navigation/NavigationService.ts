import { CommonActions, RouteProp } from '@react-navigation/native'

let _navigator = null

function setTopLevelNavigator(navigatorRef) {
  _navigator = navigatorRef
}

function navigate(routeName, params?) {
  if (_navigator) {
    _navigator.dispatch(
      CommonActions.navigate({
        name: routeName,
        params,
      })
    )
  }
}

function reset(params: { index: number; routes: { name: string; params?: object }[] }) {
  if (_navigator) {
    _navigator.dispatch(CommonActions.reset(params))
  }
}

function getRootState() {
  return _navigator?.getRootState()
}
function getCurrentRoute() {
  return _navigator?.getCurrentRoute()
}

export default {
  navigate,
  reset,
  getRootState,
  getCurrentRoute,
  setTopLevelNavigator,
}
