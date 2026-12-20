import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import * as icons from '@element-plus/icons-vue'
import { elementIcons } from '../src/utils/elementIcons.js'

test('Element Plus 图标按需注册覆盖源码中全部静态与动态引用', () => {
  const iconNames = new Set(Object.keys(icons).filter((key) => /^[A-Z]/.test(key)))
  const files = []
  const walk = (directory) => {
    for (const name of readdirSync(directory)) {
      const filePath = join(directory, name)
      if (statSync(filePath).isDirectory()) walk(filePath)
      else if (/\.(vue|ts|js)$/.test(filePath)) files.push(filePath)
    }
  }
  walk('src')

  const referenced = new Set()
  for (const file of files) {
    if (file.endsWith('elementIcons.js')) continue
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(/['"]([A-Z][A-Za-z0-9]+)['"]/g)) {
      if (iconNames.has(match[1])) referenced.add(match[1])
    }
    for (const match of text.matchAll(/<([A-Z][A-Za-z0-9]*)\b/g)) {
      if (iconNames.has(match[1])) referenced.add(match[1])
    }
  }

  const registered = new Set(Object.keys(elementIcons))
  const missing = [...referenced].filter((name) => !registered.has(name))
  assert.deepEqual(missing, [], `以下图标未注册：${missing.join(', ')}`)
  assert.ok(registered.size < iconNames.size, '应只注册使用到的图标，而不是全量注册')
  for (const name of registered) assert.ok(iconNames.has(name), `未知图标：${name}`)
})
