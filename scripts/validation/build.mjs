import { build } from 'esbuild'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const read = (f) => readFileSync(f, 'utf8')
const toolkit = 'scripts/validation/'
const r2 = process.argv.includes('--rendering')
const out = process.argv[2] || 'Apex-Hardware.html'
const { outputFiles } = await build({
  entryPoints: [toolkit + 'run.js'],
  minify: true,
  write: false,
  bundle: true,
  format: 'iife',
  define: {
    LAB_RENDERING: JSON.stringify(r2),
    LAB_REVISION: JSON.stringify(execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()),
  },
  plugins: [
    {
      name: 'reuse-capture',
      setup(ctx) {
        // Reuse the same deterministic setup and timing code as Playwright, with
        // static resolution of imports so file:// works without a web server.
        ctx.onLoad({ filter: /visual\/harness\.js$/ }, (args) => ({
          contents:
            'export default ' +
            read(args.path)
              .replace(/^;\s*/, '')
              .replace(
                "import('/src/world.js')",
                r2 ? "import('/src/r2/world.js')" : "import('/src/world.js')",
              )
              .replaceAll("import('/src/", "import('../../src/")
              .replace("import('/lab-pilot.mjs')", "import('./pilot.mjs')"),
          loader: 'js',
          resolveDir: resolve('scripts/visual'),
        }))
      },
    },
  ],
})
const assets = {}
for (const name of readdirSync('assets')) {
  if (!/\.(webp|jpg|png|glb|hdr)$/.test(name) || /_4k\.|^(cover|m4|r8)\./.test(name)) continue
  if (name === 'r2-car-lod.glb' || (!r2 && name.startsWith('r2-'))) continue
  const type = {
    glb: 'model/gltf-binary',
    hdr: 'application/octet-stream',
    jpg: 'image/jpeg',
    webp: 'image/webp',
    png: 'image/png',
  }[name.split('.').pop()]
  assets[name] = 'data:' + type + ';base64,' + readFileSync('assets/' + name).toString('base64')
}
const licences = ['three', 'cars', 'circuits', 'meshoptimizer', ...(r2 ? ['rendering'] : [])]
  .map((n) => read('licenses/' + n + '.txt'))
  .concat(read('node_modules/fflate/LICENSE'))
  .join('\n')
writeFileSync(
  out,
  read(toolkit + 'index.html')
    .replace(' / &nbsp; SPA', r2 ? ' / &nbsp; SPA · Rendering 2.0' : ' / &nbsp; SPA')
    .replace(
      '<!-- BUILD -->',
      () =>
        '<script>window.apexAssets=' +
        JSON.stringify(assets) +
        ';<\/script>\n<script>' +
        outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script') +
        '<\/script>\n<!--\n' +
        licences +
        '\n-->',
    ),
)
console.log(out)
