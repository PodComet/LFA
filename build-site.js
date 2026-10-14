#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { dataScript } = require('./lib/persistence');
const dataDir = process.env.LFA_DATA_DIR || path.join(__dirname, 'data');
const siteDir = process.env.LFA_SITE_DIR || path.join(__dirname, 'site');
const src = path.join(__dirname, 'site-src');
const read = file => fs.readFileSync(file, 'utf8');
const faces = 'const FACES = (() => { const module = { exports: {} };\n' + read(path.join(__dirname, 'lib/faces.js')) + '\nreturn module.exports; })();\n';
const kits = 'const KITS = (() => { const module = { exports: {} };\n' + read(path.join(__dirname, 'lib/kits.js')) + '\nreturn module.exports; })();\n';
const app = fs.readdirSync(src).filter(f => f.endsWith('.js')).sort().map(f => read(path.join(src, f))).join('\n');
const config = JSON.parse(read(path.join(dataDir, 'config.json')));
const title = String(config.league.shortName + ' — ' + config.league.name).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const html = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>' + title + '</title><style>' + read(path.join(src, 'style.css')) + '</style></head><body><div id="app"><nav id="nav" aria-label="Main navigation"></nav><main id="main"></main></div><script>/*__DATA_START__*/' + dataScript(dataDir) + '/*__DATA_END__*/</script><script>' + faces + kits + read(path.join(__dirname, 'lib/replay-draw.js')) + app + '</script></body></html>';
fs.mkdirSync(siteDir, { recursive: true });
fs.writeFileSync(path.join(siteDir, 'index.html'), html);
console.log('Built site/index.html (' + (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) + ' MB)');
