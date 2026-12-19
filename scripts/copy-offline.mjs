import { copyFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'

const source = resolve('offline-build/法佑青年-离线版.html')
const target = resolve('法佑青年-离线版.html')

await copyFile(source, target)
await Promise.all([
  copyFile(resolve('public/manifest.webmanifest'), resolve('manifest.webmanifest')),
  copyFile(resolve('public/sw.js'), resolve('sw.js')),
  copyFile(resolve('public/icon.svg'), resolve('icon.svg'))
])
const info = await stat(target)
console.log(`离线版已生成：${target}`)
console.log(`文件大小：${(info.size / 1024 / 1024).toFixed(2)} MB`)
