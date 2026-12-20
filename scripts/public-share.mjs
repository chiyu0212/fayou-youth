import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import qrcode from 'qrcode-terminal'
import QRCode from 'qrcode'
import { handleLegalApi } from './legal-api.mjs'

const [html, manifest, serviceWorker, icon] = await Promise.all([
  readFile(resolve('法佑青年-离线版.html')),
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

let currentPort = Number(process.env.PORT || 8080)
let tunnel
let publicUrl = ''
let retryTimer
let shuttingDown = false

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname

  if (pathname.startsWith('/api/')) {
    await handleLegalApi(request, response)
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

  const acceptsGzip = process.env.PUBLIC_GZIP !== '0' && request.headers['accept-encoding']?.includes('gzip')
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': acceptsGzip ? gzipHtml.length : html.length,
    'Content-Encoding': acceptsGzip ? 'gzip' : 'identity',
    Vary: 'Accept-Encoding'
  })
  response.end(acceptsGzip ? gzipHtml : html)
})

function startTunnel() {
  tunnel = spawn(
    'ssh',
    [
      '-o',
      'StrictHostKeyChecking=no',
      '-o',
      'ServerAliveInterval=30',
      '-o',
      'ServerAliveCountMax=3',
      '-o',
      'TCPKeepAlive=yes',
      '-o',
      'ExitOnForwardFailure=yes',
      '-C',
      '-R',
      `80:127.0.0.1:${currentPort}`,
      'nokey@localhost.run'
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
  )

  const handleLog = (chunk) => {
    const text = chunk.toString()
    const match = text.match(/https:\/\/[a-z0-9-]+\.lhr\.life/i)
    if (!match || publicUrl) return
    publicUrl = match[0]
    console.log('')
    console.log('  ═══════════════════════════════════════════')
    console.log('  公网访问已开启，手机扫码或打开以下地址：')
    console.log(`  ${publicUrl}`)
    console.log('  ═══════════════════════════════════════════')
    console.log('')
    qrcode.generate(publicUrl, { small: true })
    writeFile(resolve('手机公网访问地址.txt'), `${publicUrl}\n`, 'utf8').catch(() => {})
    QRCode.toFile(resolve('手机扫码访问.png'), publicUrl, {
      width: 460,
      margin: 2,
      color: { dark: '#14251f', light: '#ffffff' }
    }).catch(() => {})
    console.log('  地址已保存到：手机公网访问地址.txt')
    console.log('  二维码已保存到：手机扫码访问.png')
    console.log('  请保持此窗口开启；关闭窗口后公网地址会失效。')
    console.log('')
  }

  tunnel.stdout.on('data', handleLog)
  tunnel.stderr.on('data', handleLog)
  tunnel.on('exit', (code) => {
    if (shuttingDown) return
    console.log(`\n公网连接已断开（代码 ${code}），3 秒后自动重连...`)
    publicUrl = ''
    retryTimer = setTimeout(startTunnel, 3000)
  })
}

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && currentPort < 8090) {
    currentPort += 1
    server.listen(currentPort, '127.0.0.1')
    return
  }
  console.error('本地服务启动失败：', error.message)
  process.exit(1)
})

server.on('listening', () => {
  console.log('')
  console.log('  正在创建手机公网访问地址，请稍候...')
  console.log('  首次连接通常需要 5-15 秒。')
  startTunnel()
})

server.listen(currentPort, '127.0.0.1')

function shutdown() {
  shuttingDown = true
  clearTimeout(retryTimer)
  tunnel?.kill()
  server.close()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
