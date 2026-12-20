import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'
import prettier from 'eslint-config-prettier/flat'

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'offline-build/**',
      '.runtime/**',
      '.screenshots/**',
      '.workbuddy/**',
      'docs/**',
      'public/sw.js',
      '法佑青年-离线版.html',
      '*.genie',
      'icon.svg',
      'manifest.webmanifest'
    ]
  },
  js.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  beautifyNoFormatOverrides(),
  prettier,
  {
    files: ['**/*.{js,mjs,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node
      }
    },
    rules: {
      'vue/multi-word-component-names': 'off',
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }]
    }
  }
]

// 仅调整与 Vue 模板风格相关的少量规则，避免与项目现有组件约定冲突；放在 prettier 之前生效。
function beautifyNoFormatOverrides() {
  return {
    rules: {
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'vue/html-self-closing': 'off',
      'vue/html-indent': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/first-attribute-linebreak': 'off'
    }
  }
}
