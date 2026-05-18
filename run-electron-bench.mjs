// Launches the Electron bench via Playwright's _electron driver and streams
// the renderer's console output to the parent terminal. Usage:
//   node run-electron-bench.mjs           # satteri native
//   node run-electron-bench.mjs --wasm    # satteri WASM (NAPI_RS_FORCE_WASI=1)

import { _electron as electron } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const wasm = process.argv.includes('--wasm')
const env = { ...process.env }
if (wasm) env.NAPI_RS_FORCE_WASI = '1'

const electronApp = await electron.launch({
  args: [path.join(__dirname, 'electron-main.cjs')],
  env,
  timeout: 30_000,
})

const win = await electronApp.firstWindow({ timeout: 30_000 })

win.on('console', (msg) => {
  process.stdout.write(msg.text() + '\n')
})
win.on('pageerror', (err) => {
  process.stderr.write(`pageerror: ${err.stack || err.message}\n`)
})

try {
  const result = await win.waitForFunction(
    () => globalThis.__benchExit,
    null,
    { timeout: 600_000 },
  )
  const value = await result.jsonValue()
  await electronApp.close()
  process.exit(value.ok ? 0 : 1)
} catch (err) {
  process.stderr.write(`driver failure: ${err.stack || err.message}\n`)
  try {
    await electronApp.close()
  } catch {}
  process.exit(2)
}
