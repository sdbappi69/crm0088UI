#!/usr/bin/env node
/**
 * Fails when a raw color (hex, or rgb/rgba/hsl/hsla with literal numbers) appears in src/**\/*.{ts,tsx,css} outside
 * src/theme/tokens.ts, the one home of color values. Unit tests (*.test.ts, *.test.tsx) are skipped: they feed
 * colors to the color functions on purpose.
 *
 * ALLOW lists exceptions, each with its reason; keep it empty unless a third-party canvas truly needs a literal.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const SRC = join(root, 'src')
const HOME = join('src', 'theme', 'tokens.ts')
/** path (relative, forward slashes) -> reason */
const ALLOW = {}

const HEX = /#[0-9a-fA-F]{3,8}\b/g
const FUNC = /\b(?:rgba?|hsla?)\(\s*(?:\d|\.\d)/g

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* walk(p)
    else if (/\.(ts|tsx|css)$/.test(name) && !/\.test\.tsx?$/.test(name)) yield p
  }
}

const found = []
for (const file of walk(SRC)) {
  const rel = relative(root, file)
  const key = rel.split(sep).join('/')
  if (rel === HOME || ALLOW[key]) continue
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      // A hex-looking run inside an identifier or URL fragment is not a color: require a non-word char before #.
      const hits = [...line.matchAll(HEX)].filter((m) => !/[\w&/]/.test(line[m.index - 1] ?? ' ')).map((m) => m[0])
      hits.push(...[...line.matchAll(FUNC)].map((m) => m[0]))
      if (hits.length) found.push(`${key}:${i + 1}: ${hits.join(', ')}  ${line.trim().slice(0, 120)}`)
    })
}

if (found.length) {
  console.error(`Raw colors outside ${HOME.split(sep).join('/')} (move them into the theme tokens):\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`lint:colors OK: no raw colors outside ${HOME.split(sep).join('/')}${Object.keys(ALLOW).length ? ` (allowed: ${Object.keys(ALLOW).join(', ')})` : ''}`)
