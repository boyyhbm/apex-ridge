import { build } from 'esbuild'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
const out = process.env.OUT
mkdirSync(out, { recursive: true })
for (const name of ['index.html', 'review.html', 'style.css', 'credits.txt'])
  if (existsSync('environment/' + name)) copyFileSync('environment/' + name, out + '/' + name)
await build({
  entryPoints: ['environment/main.js'],
  format: 'esm',
  target: 'es2022',
  outfile: out + '/world.js',
  bundle: true,
  minify: true,
})
await build({
  entryPoints: ['environment/compare-source.js'],
  format: 'esm',
  target: 'es2022',
  outfile: out + '/compare.js',
  bundle: true,
  minify: true,
})
