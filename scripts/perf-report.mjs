// 构建产物与首屏加载基线：统计 dist 产物体积，并用项目内 Chromium 本地预览首页/Agent 页冷加载。
// 仅用于同一机器前后对比，不等同于 Lighthouse 评分或真实网络用户体验。
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { preview } from 'vite'
import { chromium } from './browser.mjs'

function collectAssets(directory) {
  const assets = []
  const walk = (current) => {
    for (const name of readdirSync(current)) {
      const filePath = join(current, name)
      if (statSync(filePath).isDirectory()) walk(filePath)
      else assets.push({ file: filePath.slice(directory.length + 1).replace(/\\/g, '/'), ...sizeOf(filePath) })
    }
  }
  walk(directory)
  return assets
}

function sizeOf(filePath) {
  const buffer = readFileSync(filePath)
  return { rawBytes: buffer.byteLength, gzipBytes: gzipSync(buffer, { level: 9 }).length }
}

function summarizeAssets() {
  const distDirectory = resolve('dist')
  const assets = collectAssets(distDirectory)
  const sum = (list, key) => list.reduce((total, item) => total + item[key], 0)
  const js = assets.filter((item) => item.file.endsWith('.js'))
  const css = assets.filter((item) => item.file.endsWith('.css'))
  const indexHtml = assets.find((item) => item.file === 'index.html')
  return {
    generatedAt: new Date().toISOString(),
    fileCount: assets.length,
    indexHtmlBytes: indexHtml?.rawBytes || 0,
    js: { count: js.length, rawBytes: sum(js, 'rawBytes'), gzipBytes: sum(js, 'gzipBytes') },
    css: { count: css.length, rawBytes: sum(css, 'rawBytes'), gzipBytes: sum(css, 'gzipBytes') },
    topFiles: assets
      .filter((item) => item.file !== 'index.html')
      .sort((left, right) => right.rawBytes - left.rawBytes)
      .slice(0, 10)
      .map((item) => ({
        file: item.file,
        rawKB: Number((item.rawBytes / 1024).toFixed(1)),
        gzipKB: Number((item.gzipBytes / 1024).toFixed(1))
      }))
  }
}

async function measureFirstLoad() {
  const server = await preview({
    root: process.cwd(),
    logLevel: 'silent',
    preview: { host: '127.0.0.1', port: 4183, strictPort: false, open: false }
  })
  const baseUrl = (server.resolvedUrls?.local?.[0] || 'http://127.0.0.1:4183/').replace(/\/$/, '')
  const browser = await chromium.launch({ channel: 'chromium', headless: true })
  const measurements = {}
  try {
    for (const [name, route] of [
      ['home', '/#/'],
      ['agent', '/#/agent']
    ]) {
      const samples = []
      for (let round = 0; round < 3; round += 1) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 960 } })
        const page = await context.newPage()
        await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle', timeout: 45000 })
        await page.waitForTimeout(400)
        samples.push(
          await page.evaluate(() => {
            const navigation = performance.getEntriesByType('navigation')[0]
            const paints = performance.getEntriesByType('paint')
            const resources = performance.getEntriesByType('resource')
            const scripts = resources.filter((entry) => /\.js(\?|$)/.test(entry.name))
            const styles = resources.filter((entry) => /\.css(\?|$)/.test(entry.name))
            const total = (list, key) => list.reduce((sum, entry) => sum + (entry[key] || 0), 0)
            return {
              domContentLoadedMs: Math.round(navigation?.domContentLoadedEventEnd || 0),
              loadMs: Math.round(navigation?.loadEventEnd || 0),
              firstContentfulPaintMs: Math.round(
                paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime || 0
              ),
              resourceCount: resources.length,
              jsCount: scripts.length,
              jsEncodedKB: Number((total(scripts, 'encodedBodySize') / 1024).toFixed(1)),
              jsDecodedKB: Number((total(scripts, 'decodedBodySize') / 1024).toFixed(1)),
              cssCount: styles.length,
              cssEncodedKB: Number((total(styles, 'encodedBodySize') / 1024).toFixed(1)),
              cssDecodedKB: Number((total(styles, 'decodedBodySize') / 1024).toFixed(1))
            }
          })
        )
        await context.close()
      }
      const pick = (key) => {
        const values = samples.map((sample) => sample[key]).sort((left, right) => left - right)
        return values[Math.floor(values.length / 2)]
      }
      measurements[name] = {
        route,
        median: {
          domContentLoadedMs: pick('domContentLoadedMs'),
          loadMs: pick('loadMs'),
          firstContentfulPaintMs: pick('firstContentfulPaintMs'),
          resourceCount: pick('resourceCount'),
          jsCount: pick('jsCount'),
          jsEncodedKB: pick('jsEncodedKB'),
          jsDecodedKB: pick('jsDecodedKB'),
          cssCount: pick('cssCount'),
          cssEncodedKB: pick('cssEncodedKB'),
          cssDecodedKB: pick('cssDecodedKB')
        },
        samples
      }
    }
  } finally {
    await browser.close()
    await new Promise((resolveClose) => server.httpServer.close(resolveClose))
  }
  return measurements
}

function toKB(bytes) {
  return Number((bytes / 1024).toFixed(1))
}

const report = {
  note: '本机 dist 产物体积 + vite preview 下 Chromium 冷加载中位数（3 次）；仅用于同机前后对比，不是 Lighthouse 评分或线上真实网络数据。',
  assets: summarizeAssets(),
  firstLoad: await measureFirstLoad()
}

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const outFile = outIndex >= 0 ? args[outIndex + 1] : 'docs/eval/perf-report.json'
if (outFile) {
  const target = resolve(outFile)
  mkdirSync(resolve(target, '..'), { recursive: true })
  writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
}

console.log(
  'JS 产物：',
  `${report.assets.js.count} 个，原始 ${toKB(report.assets.js.rawBytes)} KB，gzip ${toKB(report.assets.js.gzipBytes)} KB`
)
console.log(
  'CSS 产物：',
  `${report.assets.css.count} 个，原始 ${toKB(report.assets.css.rawBytes)} KB，gzip ${toKB(report.assets.css.gzipBytes)} KB`
)
for (const [name, data] of Object.entries(report.firstLoad)) {
  console.log(
    `${name}：FCP ${data.median.firstContentfulPaintMs} ms，DOMContentLoaded ${data.median.domContentLoadedMs} ms，load ${data.median.loadMs} ms，` +
      `JS ${data.median.jsEncodedKB} KB（${data.median.jsCount} 个），CSS ${data.median.cssEncodedKB} KB（${data.median.cssCount} 个）`
  )
}
if (outFile) console.log('已写入：', resolve(outFile))
