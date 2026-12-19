import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [
    vue(),
    viteSingleFile({
      outputFileName: '法佑青年-离线版.html',
      removeViteModuleLoader: true
    })
  ],
  base: './',
  build: {
    outDir: 'offline-build',
    emptyOutDir: true,
    chunkSizeWarningLimit: 5000
  }
})
