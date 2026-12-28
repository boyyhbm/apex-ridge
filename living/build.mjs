import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { writeFileSync, readFileSync } from 'node:fs'
const hash = (f) =>
  createHash('sha256')
    .update(readFileSync('living/' + f))
    .digest('hex')
    .slice(0, 12)
await build({
  entryPoints: ['living/main.js'],
  bundle: true,
  supported: { 'template-literal': false },
  minify: true,
  outfile: 'living/park.js',
})
writeFileSync(
  'living/index.html',
  readFileSync('index.html', 'utf8')
    .replace('<head>', '<head>\n    <base href="../" />')
    .replace(/<title>.*?<\/title>/, '<title>APEX RIDGE · Living World / beta.7</title>')
    .replace(
      /<script defer src="game.js.*?<\/script>/,
      '<link rel="stylesheet" href="living/park.css?v=' +
        hash('park.css') +
        '" />\n    <script defer src="living/park.js?v=' +
        hash('park.js') +
        '"></script>',
    )
    .replace(/ +<link rel="preload".*?\/>/, '')
    .replace(/<body>/, '<body class="park-boot"><div id="park"></div>'),
)
