import { build } from 'esbuild'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const read = (f) => readFileSync(f, 'utf8')
const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 12)
const version = JSON.parse(read('package.json')).version
const release = process.argv.includes('--release')
const revision = release
  ? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  : JSON.parse(read('release.json')).revision
if (release)
  execFileSync('git', [
    'diff',
    '--exit-code',
    'HEAD',
    '--',
    'src', 'living', 'atelier', 'environment', 'fidelity', 'scripts/delivery',
    'assets',
    'index.html',
    'photolab.html',
    'rendering.html',
    'style.css',
    'package.json',
  ])
const assets = Object.fromEntries(
  readdirSync('assets')
    .sort()
    .map((f) => [f, hash('assets/' + f)]),
)
await build({ entryPoints: ['living/main.js'], supported: { 'template-literal': false }, bundle: true, minify: true, outfile: 'game.js' })
const tag = (s) =>
  s.replace(/assets\/([\w.-]+)(?:\?v=[\w.-]+)?/g, (_, name) => 'assets/' + name + '?v=' + assets[name])
const css = tag(read('style.css'))
writeFileSync('style.css', css)
const game = hash('game.js'),
  style = hash('style.css')
const worldStyles = Object.fromEntries(['park','world','interior'].map(k => {
  const name = 'living/' + k + '.css'
  return [name, hash(name)]
}))
let html = tag(read('index.html'))
  .replace(/(living\/\w+\.css)\?v=[\w.-]+/g, (_, file) => file + '?v=' + worldStyles[file])
  .replace(/(game.js|style.css)\?v=[\w.-]+/g, (_, file) => file + '?v=' + (file === 'game.js' ? game : style))
  .replace(
    /<script>window.apexDigests=.*?<\/script>/,
    '<script>window.apexDigests=' + JSON.stringify(assets) + '</script>',
  )
  .replace(
    /<a id="version".*?<\/a>/,
    '<a id="version" target="_blank" rel="noopener" href="https://github.com/boyyhbm/apex-ridge/blob/main/CHANGELOG.md" title="История версий">v' +
      version +
      ' · ' +
      revision.slice(0, 7) +
      '</a>',
  )
writeFileSync('index.html', html)
writeFileSync('release.json', JSON.stringify({ version, revision, game, style, worldStyles, assets }, null, 2) + '\n')
await build({ entryPoints: ['src/lab/main.js'], bundle: true, minify: true, outfile: 'photolab.js' })
const lab = read('photolab.html')
  .replace(/photolab.js\?v=[\w.-]+/, 'photolab.js?v=' + hash('photolab.js'))
  .replace(
    /<script>window.apexDigests=.*?<\/script>/,
    '<script>window.apexDigests=' + JSON.stringify(assets) + '</script>',
  )
writeFileSync('photolab.html', lab)
await build({ entryPoints: ['src/r2/main.js'], bundle: true, minify: true, outfile: 'rendering.js' })
const comparison = tag(read('rendering.html'))
  .replace(/rendering.js\?v=[\w.-]+/, 'rendering.js?v=' + hash('rendering.js'))
  .replace(
    /<script>window.apexDigests=.*?<\/script>/,
    '<script>window.apexDigests=' + JSON.stringify(assets) + '</script>',
  )
writeFileSync('rendering.html', comparison)
