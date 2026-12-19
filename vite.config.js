import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath } from 'vite'
import vue from '@vitejs/plugin-vue'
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
  plugins: [vue(), legalApiPlugin()],
  server: {
    host: deployPort ? '0.0.0.0' : '127.0.0.1',
    ...(deployPort ? { allowedHosts: true } : {}),
    // Portable runtimes contain logs and browser profiles, not application assets.
    watch: { ignored: [runtimeFiles] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', runtimeFiles] },
    port: deployPort || 5173
  }
})
