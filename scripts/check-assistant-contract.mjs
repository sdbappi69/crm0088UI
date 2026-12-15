#!/usr/bin/env node
/**
 * Checks that the frontend agrees with the backend's assistant intent catalog, then writes the catalog as JSON
 * for mock mode (src/assistant/catalog.generated.json, committed, so the build never needs the backend folder).
 *
 *   npm run check:assistant
 *   ASSISTANT_INTENTS=/path/to/intents.yml npm run check:assistant
 *
 * Fails when:
 *   - a backend intent id has no entry in src/assistant/intents.ts, or the frontend has one the backend does not
 *   - the permissions of an intent differ
 *   - a highlights id has no data-assist="..." in src/
 *   - an intent requires an availability key that src/config/availability.ts does not define
 *   - a route in the registry is not a route in src/router.tsx
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from 'yaml'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ymlPath = resolve(process.env.ASSISTANT_INTENTS ?? join(root, '../crm0088API/src/main/resources/assistant/intents.yml'))
const outPath = join(root, 'src/assistant/catalog.generated.json')

let yml
try {
  yml = readFileSync(ymlPath, 'utf8')
} catch {
  console.error(`Cannot read ${ymlPath}. Set ASSISTANT_INTENTS to the backend intents.yml.`)
  process.exit(2)
}
const backend = parse(yml).intents
const { INTENTS } = await import(pathToFileURL(join(root, 'src/assistant/intents.ts')).href)

const errors = []
const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join()

// 1. Ids, both ways.
const backendIds = new Set(backend.map((i) => i.id))
for (const i of backend) if (!INTENTS[i.id]) errors.push(`intent ${i.id}: missing in src/assistant/intents.ts`)
for (const id of Object.keys(INTENTS)) if (!backendIds.has(id)) errors.push(`intent ${id}: in src/assistant/intents.ts but not in intents.yml`)

// 2. Permissions.
for (const i of backend) {
  const fe = INTENTS[i.id]
  if (fe && !sameSet(i.permissions ?? [], fe.permissions)) {
    errors.push(`intent ${i.id}: permissions differ (backend [${(i.permissions ?? []).join(', ')}], frontend [${fe.permissions.join(', ')}])`)
  }
}

// 3. Highlights have a data-assist target somewhere in src/.
function files(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|jsx?)$/.test(n) ? [p] : []
  })
}
const sources = files(join(root, 'src')).map((p) => ({ p, text: readFileSync(p, 'utf8') }))
const escape = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const targetFiles = (id) => {
  // data-assist="id", or a prop a component forwards to data-assist (printAssist="id", assist="id").
  const exact = new RegExp(`(?:data-assist|\\b[a-z]*[aA]ssist)="${escape(id)}"`)
  // A family of stable ids from fixed keys, for example data-assist={`settings.tab.${key}`} for "settings.tab".
  const family = `data-assist={\`${id}.\${`
  return sources.filter((s) => exact.test(s.text) || s.text.includes(family)).map((s) => relative(root, s.p))
}
// Intents can depend on demo actions (src/config/availability.ts); their keys must exist there.
const availabilityText = readFileSync(join(root, 'src/config/availability.ts'), 'utf8')
const demoKeys = new Set([...availabilityText.matchAll(/'([\w.]+)':\s*'demo'/g)].map((m) => m[1]))
const demoIntents = Object.entries(INTENTS).filter(([, d]) => (d.requires ?? []).some((k) => demoKeys.has(k))).map(([id]) => id)
for (const [id, d] of Object.entries(INTENTS)) for (const k of d.requires ?? []) if (!availabilityText.includes(`'${k}':`)) errors.push(`intent ${id}: requires unknown availability key ${k}`)
const highlightIds = [...new Set(backend.flatMap((i) => i.highlights ?? []))].sort()
const highlightRows = highlightIds.map((id) => ({ id, where: targetFiles(id) }))
for (const h of highlightRows) if (!h.where.length) errors.push(`highlight ${h.id}: no data-assist="${h.id}" in src/`)

// 4. Registry routes exist in router.tsx.
const router = readFileSync(join(root, 'src/router.tsx'), 'utf8')
const routerPaths = new Set([...router.matchAll(/(?:guarded\(|path:\s*)'([^']+)'/g)].map((m) => m[1]))
for (const [id, def] of Object.entries(INTENTS)) {
  for (const r of def.routes) if (!routerPaths.has(r)) errors.push(`intent ${id}: route ${r} is not in src/router.tsx`)
}

// Output for mock mode.
const catalog = backend.map((i) => ({
  id: i.id,
  title: i.title,
  description: i.description,
  examples: i.examples ?? [],
  permissions: i.permissions ?? [],
  tenantTypes: i.tenantTypes ?? [],
  params: (i.params ?? []).map((p) => ({ name: p.name, type: p.type, required: !!p.required, values: p.values ?? null })),
  guide: i.guide ?? [],
  highlights: i.highlights ?? [],
  followUps: i.followUps ?? [],
}))
writeFileSync(outPath, JSON.stringify(catalog, null, 2) + '\n')

console.log(`Backend catalog: ${relative(process.cwd(), ymlPath)} (${backend.length} intents)`)
console.log(`Frontend registry: src/assistant/intents.ts (${Object.keys(INTENTS).length} intents)`)
console.log(`Highlights: ${highlightRows.length} ids, ${highlightRows.filter((h) => h.where.length).length} with a data-assist target`)
console.log(`Intents that run in demo mode (VITE_DEMO_FEATURES): ${demoIntents.sort().join(', ') || 'none'}`)
console.log(`Wrote ${relative(process.cwd(), outPath)}`)
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`)
  for (const e of errors) console.error(`  - ${e}`)
  process.exit(1)
}
console.log('\nContract OK')
