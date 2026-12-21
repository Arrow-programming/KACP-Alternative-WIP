import react from '@vitejs/plugin-react'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { defineConfig, transformWithOxc } from 'vite'

const jsWithJsx = {
  name: 'vite:js-jsx',
  enforce: 'pre',
  async transform(code, id) {
    const file = id.split('?')[0].replace(/\\/g, '/')
    if (file.includes('/node_modules/') || !/\/src\/.*\.js$/.test(file)) return null

    const result = await transformWithOxc(code, file, {
      lang: 'jsx',
      jsx: { runtime: 'automatic' },
    })
    return { code: result.code, map: result.map }
  },
}

export default defineConfig({
  // GitHub Pages uses a subpath; CloverCode hosting sets the domain root.
  base: process.env.DEPLOY_BASE_PATH || '/KACP-Alternative-WIP/',
  devtools: {
    apply: 'serve',
  },
  server: {
    proxy: {
      '/__project-storage': {
        target: 'https://storage.clovercode.org',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/__project-storage/, ''),
        configure(proxy) {
          proxy.on('proxyReq', proxyReq => proxyReq.removeHeader('origin'));
        },
      },
      '/__s3-upload-legacy': {
        target: 'https://storage.64-130-34-143.sslip.io',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/__s3-upload-legacy/, ''),
        configure(proxy) {
          proxy.on('proxyReq', proxyReq => proxyReq.removeHeader('origin'));
        },
      },
      '/__s3-upload': {
        target: 'https://storage.clovercode.org',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/__s3-upload/, ''),
        configure(proxy) {
          proxy.on('proxyReq', proxyReq => proxyReq.removeHeader('origin'));
        },
      },
    },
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
