import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath } from 'vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { handleLegalApi } from './scripts/legal-api.mjs'

const runtimeFiles = normalizePath(fileURLToPath(new URL('./.runtime/', import.meta.url))) + '**'

function legalApiPlugin() {
  return {
    name: 'legal-api',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith('/api/')) return next()
        handleLegalApi(request, response).catch((error) => {
          if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
          response.end(JSON.stringify({ error: error.message || 'API 处理失败' }))
        })
      })
    }
  }
}

// 本地默认只监听 127.0.0.1；云托管注入 PORT 时监听 0.0.0.0 并允许反向代理域名。
const deployPort = Number(process.env.PORT) || 0

export default defineConfig({
  plugins: [
    vue(),
    // Element Plus 模板组件按需自动引入；组件 CSS 在 src/main.ts 统一于 main.css 之前引入，保持自定义覆盖样式顺序。
    Components({ dts: false, resolvers: [...ElementPlusResolver({ importStyle: false })] }),
    legalApiPlugin()
  ],
  server: {
    host: deployPort ? '0.0.0.0' : '127.0.0.1',
    ...(deployPort ? { allowedHosts: true } : {}),
    // Portable runtimes contain logs and browser profiles, not application assets.
    watch: { ignored: [runtimeFiles] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', runtimeFiles] },
    port: deployPort || 5173
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        // 把体积大且变动少的第三方库拆成独立缓存分块，业务页面路由本身已按需懒加载。
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/[\\/]node_modules[\\/](echarts|zrender)[\\/]/.test(id)) return 'vendor-echarts'
          if (/[\\/]node_modules[\\/](@element-plus|element-plus)[\\/]/.test(id)) return 'vendor-element-plus'
          if (/[\\/]node_modules[\\/](vue|@vue|vue-router)[\\/]/.test(id)) return 'vendor-vue'
          if (/[\\/]node_modules[\\/](qrcode|qrcode-terminal)[\\/]/.test(id)) return 'vendor-qrcode'
          return 'vendor'
        }
      }
    }
  }
})
