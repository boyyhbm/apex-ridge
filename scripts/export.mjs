import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const html = readFileSync('index.html', 'utf8')
const css = readFileSync('style.css', 'utf8') + '\n' + readFileSync('living/interior.css', 'utf8')
// The legacy self-contained HTML export cannot stream the campus from file://.
import { build } from 'esbuild'
const js = (await build({entryPoints:['src/main.js'], bundle:true,minify:true,write:false})).outputFiles[0].text
  .replaceAll(
    'licenses/circuits.txt',
    'https://github.com/boyyhbm/apex-ridge/blob/dev/spa-visual-lab/licenses/circuits.txt',
  )
  .replace(
    'licenses/cars.txt',
    'https://github.com/boyyhbm/apex-ridge/blob/dev/spa-visual-lab/licenses/cars.txt',
  )
const assets = {}
for (const file of readdirSync('assets')) {
  if (file.startsWith('r2-')) continue
  const mime = {
    glb: 'model/gltf-binary',
    hdr: 'application/octet-stream',
    svg: 'image/svg+xml',
    woff2: 'font/woff2',
    jpg: 'image/jpeg',
    png: 'image/png',
    mp3: 'audio/mpeg',
    webp: 'image/webp',
  }[file.split('.').pop()]
  const data = readFileSync('assets/' + file).toString('base64')
  assets[file] = 'data:' + mime + ';base64,' + data
}
const inline = html
  .replace(/<link[^>]*href="living\/[^>]+>/g, '')
  .replace(/<body class="park-boot">\s*<div id="park"><\/div>/, '<body>')
  .replace('href="rendering.html"', 'href="https://boyyhbm.github.io/apex-ridge/rendering.html"')
  .replace('href="photolab.html"', 'href="https://boyyhbm.github.io/apex-ridge/photolab.html"')
  .replace(/<link[^>]*rel="preload"[^>]*>/, '')
  .replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script defer src="game\.js(?:\?[^"]*)?"><\/script>/, '')
  .replace(/assets\/([\w.-]+)(?:\?v=[\w.-]+)?/g, (_, name) => assets[name])
const textures = Object.fromEntries(
  Object.entries(assets).filter(
    ([name]) => /\.(jpg|png|glb|hdr|webp|mp3)$/.test(name),
  ),
)
// The file:// build keeps the race cars. Include the same workshop and
// uncompressed material sources without requiring a network or a WASM worker.
for (const file of readdirSync('fidelity')) {
  if (!/^(shell|service(-lod)?)\.glb$|^(day|cloud|evening|sky)\.hdr$|^display\.rgba$|^(empty|ground|plates|rear|west|south|vault)\.png$|\.webp$/.test(file)) continue
  const path = 'fidelity/' + file
  const type = /\.(png|webp)$/.test(file) ? 'image/' + file.split('.').pop() : 'application/octet-stream'
  textures[path] = 'data:' + type + ';base64,' + readFileSync(path).toString('base64')
}
const credits = readFileSync('fidelity/credits.txt','utf8') + '\n' + ['inter', 'barlow-condensed', 'three', 'meshoptimizer', 'cars', 'circuits']
  .map((file) => readFileSync('licenses/' + file + '.txt', 'utf8'))
  .join('\n')
writeFileSync(
  process.argv[2] || 'Apex-Ridge.html',
  inline.replace(
    '</body>',
    () =>
      '<script>window.apexAssets=' +
      JSON.stringify(textures) +
      ';\n' +
      js +
      '<\/script>\n<!--\n' +
      credits +
      '\n-->\n</body>',
  ),
)
