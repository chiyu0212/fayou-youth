import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [
    vue(),
    Components({ dts: false, resolvers: [...ElementPlusResolver({ importStyle: false })] }),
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
