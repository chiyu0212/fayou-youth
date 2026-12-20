import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

// Set paths before Playwright resolves its browser registry, even for direct node runs.
const runtime = fileURLToPath(new URL('../.runtime/', import.meta.url))
const tmp = join(runtime, 'tmp')
mkdirSync(tmp, { recursive: true })
mkdirSync(new URL('../.screenshots/', import.meta.url), { recursive: true })
Object.assign(process.env, {
  TEMP: tmp,
  TMP: tmp,
  TMPDIR: tmp,
  PLAYWRIGHT_BROWSERS_PATH: join(runtime, 'browsers')
})
const { chromium } = await import('playwright-core')
export { chromium }
