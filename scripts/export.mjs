import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const html = readFileSync('index.html', 'utf8')
const css = readFileSync('style.css', 'utf8')
const js = readFileSync('game.js', 'utf8')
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
    webp: 'image/webp',
  }[file.split('.').pop()]
  const data = readFileSync('assets/' + file).toString('base64')
  assets[file] = 'data:' + mime + ';base64,' + data
}
const inline = html
  .replace('href="rendering.html"', 'href="https://boyyhbm.github.io/apex-ridge/rendering.html"')
  .replace('href="photolab.html"', 'href="https://boyyhbm.github.io/apex-ridge/photolab.html"')
  .replace(/<link[^>]*rel="preload"[^>]*>/, '')
  .replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script defer src="game\.js(?:\?[^"]*)?"><\/script>/, '')
  .replace(/assets\/([\w.-]+)(?:\?v=[\w.-]+)?/g, (_, name) => assets[name])
const textures = Object.fromEntries(
  Object.entries(assets).filter(
    ([name]) => /\.(jpg|png|glb|hdr|webp)$/.test(name) && !['cover.png', 'r8.png', 'm4.png'].includes(name),
  ),
)
const credits = ['inter', 'barlow-condensed', 'three', 'meshoptimizer', 'cars', 'circuits']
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
