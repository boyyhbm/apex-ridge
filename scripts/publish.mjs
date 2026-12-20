// Run from the unpacked source directory, signed into the owner's GitHub CLI account.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
const git = (...args) => execFileSync('git', args, { stdio: 'inherit' })
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim()
const owner = gh('api', 'user', '--jq', '.login')
if (owner !== 'boyyhbm') throw new Error('Войдите в GitHub CLI как boyyhbm и повторите команду.')
if (!existsSync('game.js') || !existsSync('assets/cover.png')) throw new Error('Запустите из папки игры.')
const repo = owner + '/apex-ridge'
if (!existsSync('.git')) {
  git('init', '-b', 'main')
  git(
    'add',
    'index.html',
    'style.css',
    'game.js',
    'assets',
    'licenses',
    'scripts',
    'src',
    'test',
    'README.md',
    '.gitignore',
    '.nojekyll',
    'package.json',
    'package-lock.json',
  )
  git(
    '-c',
    'user.name=' + owner,
    '-c',
    'user.email=' + owner + '@users.noreply.github.com',
    'commit',
    '-m',
    'Launch Apex Ridge',
  )
}
const url = 'https://github.com/' + repo + '.git'
if (!process.argv.includes('--existing'))
  console.log(gh('repo', 'create', repo, '--public', '--description', 'Apex Ridge • Alpine Ring'))
// Limit GitHub CLI credentials to this command. Never force-push.
git('-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'push', url, 'HEAD:main')
console.log(
  gh(
    'api',
    '--method',
    'POST',
    'repos/' + repo + '/pages',
    '-f',
    'source[branch]=main',
    '-f',
    'source[path]=/',
    '--jq',
    '.html_url',
  ),
)
