// Classic script (no type="module") so bare specifiers resolve via Node's CJS resolver
// in the Electron renderer. webPreferences matches Inkdrop today: nodeIntegration: true,
// contextIsolation: false. Output is captured by Playwright via page.on('console').

const { ipcRenderer } = require('electron')

console.log(
  `\n=== Electron renderer: ${process.versions.electron}, Chromium ${process.versions.chrome}, V8 ${process.versions.v8}, Node ${process.versions.node} ===\n`,
)

const mitata = require('mitata')
const { bench, group, run, summary } = mitata
const satteri = require('satteri')
const { markdownToMdast } = satteri
const { fromMarkdown } = require('mdast-util-from-markdown')
const { gfm } = require('micromark-extension-gfm')
const { gfmFromMarkdown } = require('mdast-util-gfm')
const fixtures = require('./fixtures.mjs')
const { small, medium, large } = fixtures

const jsGfmOptions = {
  extensions: [gfm()],
  mdastExtensions: [gfmFromMarkdown()],
}

;(async () => {
  try {
    const { toMdast, toMdastJson } = require('@inkdropapp/markdown-rs-node')

    const isWasm = !!process.env.NAPI_RS_FORCE_WASI
    const satteriBackend = isWasm ? 'WASM' : 'native'
    console.log(`satteri backend: ${satteriBackend}\n`)

    const gfmFeatures = {
      gfm: true,
      frontmatter: false,
      math: false,
      headingAttributes: false,
    }

    const walk = (tree) => JSON.stringify(tree)

    const cases = [
      { name: 'small  (~0.5 KB)', input: small },
      { name: 'medium (~6   KB)', input: medium },
      { name: 'large  (~60  KB)', input: large },
    ]

    for (const { name, input } of cases) {
      group(
        `In-renderer parse, GFM — ${name} (${input.length.toLocaleString()} chars)`,
        () => {
          summary(() => {
            bench('js                fromMarkdown (+gfm)', () =>
              fromMarkdown(input, jsGfmOptions),
            )
            bench('markdown-rs-node  toMdast        (native)', () =>
              toMdast(input, { gfm: true }),
            )
            bench('markdown-rs-node  toMdastJson    (native)', () =>
              toMdastJson(input, { gfm: true }),
            )
            bench(
              `satteri           markdownToMdast (${satteriBackend}, lazy)`,
              () => markdownToMdast(input, { features: gfmFeatures }),
            )
          })
        },
      )

      group(
        `In-renderer parse + walk, GFM — ${name} (${input.length.toLocaleString()} chars)`,
        () => {
          summary(() => {
            bench(
              'js                fromMarkdown (+gfm)            + JSON.stringify',
              () => walk(fromMarkdown(input, jsGfmOptions)),
            )
            bench(
              'markdown-rs-node  toMdast        (native) + JSON.stringify',
              () => walk(toMdast(input, { gfm: true })),
            )
            bench(
              `satteri           markdownToMdast (${satteriBackend}) + JSON.stringify`,
              () => walk(markdownToMdast(input, { features: gfmFeatures })),
            )
          })
        },
      )

      group(
        `Option M (parse in MAIN, IPC roundtrip), GFM — ${name} (${input.length.toLocaleString()} chars)`,
        () => {
          summary(() => {
            bench(
              'toMdast        in main → structured-clone over IPC',
              async () =>
                ipcRenderer.invoke('parse:toMdast', input, { gfm: true }),
            )
            bench(
              'toMdastJson    in main → string over IPC → JSON.parse',
              async () => {
                const json = await ipcRenderer.invoke(
                  'parse:toMdastJson',
                  input,
                  { gfm: true },
                )
                return JSON.parse(json)
              },
            )
          })
        },
      )
    }

    await run({ colors: false })
    console.log('\n--- done ---\n')
    globalThis.__benchExit = { ok: true }
  } catch (err) {
    console.error(`\nbench failed: ${(err && err.stack) || err}\n`)
    globalThis.__benchExit = { ok: false, error: String((err && err.stack) || err) }
  }
})()
