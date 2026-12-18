const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
function writeJSON(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  try {
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeFileSync(fd, JSON.stringify(value, null, 2)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  }
  finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}
function dataScript(dataDir) {
  const read = name => JSON.parse(fs.readFileSync(path.join(dataDir, name + '.json'), 'utf8'));
  const league = read('league');
  const safe = data => JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `const LEAGUE=${safe(league)};const HISTORY=${safe(read('history'))};const CONFIG=${safe(read('config'))};const PREFS=${safe(read('preferences'))};const HOF=${safe(league.hallOfFame || { players: [], coaches: [] })};`;
}
module.exports = { writeJSON, dataScript };
