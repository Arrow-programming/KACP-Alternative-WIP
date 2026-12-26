import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  // public/processing.js is the vendored Processing.js library, not our code.
  globalIgnores(['dist', 'docs-api', 'public/processing.js']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
    },
  },
  {
    files: ['src/lib/AuthContext.jsx', 'src/App.jsx', 'src/components/CodeEditor/Heading.jsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
