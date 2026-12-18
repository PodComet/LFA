// PostToolUse hook (Edit|Write): rebuild the SPA and/or run the tests after a relevant edit.
// Exit 0 = quiet success; exit 2 = failure, stderr is shown to Claude.
import { spawnSync } from 'node:child_process'
import path from 'node:path'

let raw = ''
for await (const chunk of process.stdin) raw += chunk
let input = {}
try { input = JSON.parse(raw || '{}') } catch { process.exit(0) }

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd()
const filePath = input.tool_input?.file_path
if (!filePath) process.exit(0)

// Normalise: absolute Windows or POSIX path -> forward-slash path relative to the repo root.
const rel = path.relative(root, path.resolve(root, filePath)).split(path.sep).join('/')
if (rel.startsWith('../')) process.exit(0) // outside the repo

const needsBuild = /^(build-site|serve-cards|cards)\.js$|^site-src\/|^lib\/[^/]+\.js$|^data\/[^/]+\.json$/.test(rel)
const needsTests = /^(simulate|rules)\.js$|^engine\/|^lib\/|^tests\//.test(rel)

const steps = []
if (needsBuild) steps.push(['build', ['build-site.js']])
if (needsTests) steps.push(['tests', ['--test', 'tests/**/*.test.js']]) // scoped: bare `node --test` also sweeps engine/test/**/*.js (legacy runner, red)

for (const [name, args] of steps) {
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 110_000 })
  if (r.status !== 0) {
    process.stderr.write(`post-edit hook: ${name} failed after editing ${rel} (exit ${r.status})\n${r.stdout}${r.stderr}`)
    process.exit(2)
  }
  process.stdout.write(`post-edit hook: ${name} OK (${rel})\n`)
}
