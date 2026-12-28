// Bundle a test-only camera port, using the same game sources as the gallery.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
await build({
  entryPoints: ['living/main.js'],
  bundle: true,
  minify: true,
  supported: { 'template-literal': false },
  outfile: process.argv[2],
  plugins: [
    {
      name: 'survey',
      setup(b) {
        b.onLoad({ filter: /living\/(main|scene)\.js$/ }, (args) => ({
          contents: readFileSync(args.path, 'utf8')
            .replace('rig = result', 'window.rig = rig = result')
            .replace(
              'return { paint, camera',
              'return { select(id){for(const k in selected)selected[k]=Number(id===k)}, paint, camera',
            ),
        }))
      },
    },
  ],
})
