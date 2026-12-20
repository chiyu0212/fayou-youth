import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { relative, resolve, isAbsolute, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const paths = {
  project: process.cwd(),
  node: process.execPath,
  npm: process.env.npm_execpath,
  temp: tmpdir(),
  cache: process.env.npm_config_cache,
  logs: process.env.npm_config_logs_dir,
  profile: process.env.USERPROFILE,
  browsers: process.env.PLAYWRIGHT_BROWSERS_PATH
}
for (const [name, value] of Object.entries(paths)) {
  assert.ok(value, name + ': 请通过 run.cmd 启动')
  const path = resolve(value)
  const part = relative(root, path)
  console.log(name + ': ' + path)
  assert.ok(!isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep), name + ' 不在项目内')
}
