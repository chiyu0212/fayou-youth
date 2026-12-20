import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import QRCode from 'qrcode'
import { handleLegalApi } from './legal-api.mjs'

const htmlPath = resolve('法佑青年-离线版.html')
const [html, manifest, serviceWorker, icon] = await Promise.all([
  readFile(htmlPath),
  readFile(resolve('manifest.webmanifest')),
  readFile(resolve('sw.js')),
  readFile(resolve('icon.svg'))
])
const gzipHtml = gzipSync(html, { level: 9 })
const assets = {
  '/manifest.webmanifest': ['application/manifest+json; charset=utf-8', manifest],
  '/sw.js': ['text/javascript; charset=utf-8', serviceWorker],
  '/icon.svg': ['image/svg+xml; charset=utf-8', icon]
}
let port = Number(process.env.PORT || 8080)

function getLanAddresses() {
  const addresses = []
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address)
    }
  }
  return [...new Set(addresses)]
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname

  if (pathname.startsWith('/api/')) {
    await handleLegalApi(request, response)
    return
  }

  if (pathname === '/health') {
    response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('ok')
    return
  }

  if (assets[pathname]) {
    const [contentType, content] = assets[pathname]
    response.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': pathname === '/sw.js' ? 'no-cache' : 'public, max-age=3600',
      'Content-Length': content.length
    })
    response.end(content)
    return
  }

  const acceptsGzip = request.headers['accept-encoding']?.includes('gzip')
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': acceptsGzip ? gzipHtml.length : html.length,
    'Content-Encoding': acceptsGzip ? 'gzip' : 'identity',
    Vary: 'Accept-Encoding'
  })
  response.end(acceptsGzip ? gzipHtml : html)
})

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && port < 8090) {
    port += 1
    server.listen(port, '0.0.0.0')
    return
  }
  console.error('服务启动失败：', error.message)
  process.exitCode = 1
})

server.on('listening', () => {
  const lanAddresses = getLanAddresses()
  const preferredAddress =
    lanAddresses.find((address) => !address.startsWith('192.168.92.') && !address.startsWith('192.168.196.')) ||
    lanAddresses[0]
  const lanUrl = preferredAddress ? `http://${preferredAddress}:${port}/` : ''
  console.log('')
  console.log('  法佑青年 · 手机访问服务已启动')
  console.log('  ─────────────────────────────────────')
  console.log(`  电脑访问：http://localhost:${port}/`)
  for (const address of lanAddresses) {
    console.log(`  手机访问：http://${address}:${port}/`)
  }
  console.log('  ─────────────────────────────────────')
  console.log('  手机需与电脑连接同一 Wi-Fi。请保持此窗口开启。')
  console.log('')
  if (lanUrl) {
    writeFile(resolve('手机局域网地址.txt'), `${lanUrl}\n`, 'utf8').catch(() => {})
    QRCode.toFile(resolve('手机局域网访问.png'), lanUrl, {
      width: 460,
      margin: 2,
      color: { dark: '#14251f', light: '#ffffff' }
    }).catch(() => {})
  }
})

server.listen(port, '0.0.0.0')
