/** 非 React 模块（如 API 拦截器）读取当前路由，避免依赖 @react-navigation/native */

let currentPath = ''

function setCurrentPath(pathname: string) {
  currentPath = pathname || ''
}

function getCurrentRoute() {
  const segments = currentPath.split('/').filter(Boolean)
  return {
    name: segments[segments.length - 1] || currentPath || '',
    path: currentPath,
  }
}

function getCurrentPath() {
  return currentPath
}

export default {
  setCurrentPath,
  getCurrentRoute,
  getCurrentPath,
}
