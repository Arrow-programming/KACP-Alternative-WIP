import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, transformWithOxc } from 'vite'

const jsWithJsx = {
  name: 'vite:js-jsx',
  enforce: 'pre',
  async transform(code, id) {
    const file = id.split('?')[0]
    if (file.includes('/node_modules/') || !/\/src\/.*\.js$/.test(file)) return null

    const result = await transformWithOxc(code, file, {
      lang: 'jsx',
      jsx: { runtime: 'automatic' },
    })
    return { code: result.code, map: result.map }
  },
}

export default defineConfig({
  base: '/',
  devtools: {
    apply: 'serve',
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    forwardConsole: {
      unhandledErrors: true,
      logLevels: ['log', 'info', 'warn', 'error', 'debug'],
    },
  },
  plugins: [jsWithJsx, react()],
  build: {
    rollupOptions: {
      // Two pages: the cover page at the site root, and the app at /app/
      input: {
        cover: fileURLToPath(new URL('./index.html', import.meta.url)),
        app: fileURLToPath(new URL('./app/index.html', import.meta.url)),
      },
    },
  },
})