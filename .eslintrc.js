module.exports = {
  root: true,
  extends: ['universe/native', 'plugin:prettier/recommended'],
  env: {
    node: true,
  },
  rules: {
    'import/no-duplicates': 'warn', // 添加规则
    'no-undef': 'off',
  },
}
