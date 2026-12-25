import { readFileSync, readdirSync, statSync } from 'node:fs'
const inventory = {}
for (const name of readdirSync('src').sort()) {
  const source = readFileSync('src/' + name, 'utf8')
  inventory[name] = {
    lines: source.split('\n').length - 1,
    imports: Array.from(source.matchAll(/from ['"]([^'"]+)['"]/g), (m) => m[1]),
    exports: Array.from(
      source.matchAll(/export (?:async )?(?:class|function|const|let) (\w+)/g),
      (m) => m[1],
    ),
    shaderHooks: (source.match(/\.onBeforeCompile\s*=/g) || []).length,
    materials: Array.from(new Set(Array.from(source.matchAll(/new (?:T\.)?(\w+Material)\(/g), (m) => m[1]))),
  }
}
console.log(JSON.stringify(inventory, null, 2))
