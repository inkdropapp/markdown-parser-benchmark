// Bundle bench-renderer.js into a single CJS file so the renderer doesn't
// need cross-directory dynamic ESM imports (which Chromium blocks for file://
// pages). This is also closer to how Inkdrop ships in production — Webpack
// bundles the renderer into one file.

const esbuild = require('esbuild')
const path = require('node:path')

async function main() {
  const result = await esbuild.build({
    entryPoints: [path.join(__dirname, 'bench-renderer.js')],
    outfile: path.join(__dirname, 'dist/bench-renderer.bundle.js'),
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    // satteri's index.js does `createRequire(import.meta.url)` so that its
    // `require('./satteri_napi.*.node')` resolves relative to satteri itself,
    // not the consumer. Bundled as CJS, `import.meta.url` is undefined; stub
    // it to satteri's real location so the relative require finds the binary
    // (and the fallback `require('@bruits/...')` works either way since those
    // are kept external).
    define: {
      'import.meta.url': JSON.stringify(
        require('node:url').pathToFileURL(
          // satteri/dist/index.js -> satteri/index.js (the auto-generated
          // NAPI platform loader co-located with the native binding).
          path.join(path.dirname(require.resolve('satteri')), '..', 'index.js'),
        ).href,
      ),
    },
    // Resolve these at runtime via Node's require (works in Electron renderer
    // with nodeIntegration:true). mitata is ESM-only so it gets inlined.
    external: [
      'electron',
      // CJS native — runtime require works in nodeIntegration renderer.
      '@inkdropapp/markdown-rs-node',
      // satteri's per-platform NAPI sibling packages. satteri/index.js
      // require()s these at runtime; bundling them would inline the wrong
      // platform binary, so leave them external.
      '@bruits/*',
      // mitata feature-detects Bun's `bun:jsc` — runtime-only.
      'bun:jsc',
      // JS reference parser: ESM-only packages with deeply circular module
      // graphs (micromark). esbuild's ESM→CJS interop chokes on the cycles,
      // so let Node's runtime resolver handle them. Electron 42's renderer
      // ships Node 24, which supports `require()` of ESM unflagged.
      'mdast-util-from-markdown',
      'mdast-util-gfm',
      'mdast-util-gfm-*',
      'mdast-util-*',
      'micromark',
      'micromark-*',
      'micromark-extension-*',
      'micromark-factory-*',
      'micromark-util-*',
    ],
    logLevel: 'info',
  })
  if (result.errors.length) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
