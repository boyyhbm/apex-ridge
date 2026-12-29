import { build } from 'esbuild'
import { copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
const dest = resolve(process.argv[2])
mkdirSync(dest, { recursive: true })
for (const f of ['index.html', 'review.html', 'lab.css', 'credits.txt'])
  if (existsSync('fidelity/' + f)) copyFileSync('fidelity/' + f, dest + '/' + f)
await build({
  entryPoints: ['fidelity/view.js'],
  minify: true,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: dest + '/lab.js',
})
