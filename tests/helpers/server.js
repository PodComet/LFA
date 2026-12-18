// Test helper: boots serve-cards.js against a throwaway copy of data/ (+ site/) on a random port.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')

const ROOT = path.resolve(__dirname, '..', '..')

async function startServer(opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-test-'))
  fs.cpSync(path.join(ROOT, 'tests', 'fixtures', 'runtime'), dataDir, { recursive: true })
  // Own site copy: GET / has something to serve, and once Task 9 lands the server's
  // rebuildSite() (execSync with inherited env) writes here instead of the repo.
  const siteDir = path.join(dataDir, 'site')
  fs.cpSync(path.join(ROOT, 'site'), siteDir, { recursive: true })
  const port = opts.port || 0
  let baseUrl
  const child = spawn(process.execPath, [path.join(ROOT, 'serve-cards.js')], {
    cwd: ROOT,
    env: { ...process.env, LFA_SIMULATION_METHOD: 'model', LFA_PORT: String(port), LFA_DATA_DIR: dataDir, LFA_SITE_DIR: siteDir, ...(opts.env || {}) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  child.stdout.on('data',chunk=>{const m=String(chunk).match(/server: http:\/\/localhost:(\d+)/);if(m)baseUrl='http://127.0.0.1:'+m[1]})
  const exited = new Promise(resolve => child.once('exit', resolve))

  const deadline = Date.now() + 15000
  for (;;) {
    try {
      if(!baseUrl)throw new Error('Starting');
      const res = await fetch(baseUrl + '/api/league')
      if (res.status === 200) break
    } catch (e) { /* not listening yet */ }
    if (child.exitCode!==null || Date.now() > deadline) { child.kill(); throw new Error(`serve-cards.js did not answer on ${baseUrl} within 15 s`) }
    await new Promise(r => setTimeout(r, 100))
  }

  async function stop() {
    child.kill()
    await Promise.race([exited, new Promise(r => setTimeout(r, 3000))])
    fs.rmSync(dataDir, { recursive: true, force: true })
  }
  return { baseUrl, dataDir, siteDir, stop }
}

module.exports = { startServer }
