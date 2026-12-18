// tests/calibration-args.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCalibrationArgs } = require('../lib/calibration-args');
const P = [{ name: 'root', default: 'R' }, { name: 'output', default: 'docs/x.json' }, { name: 'count', default: '32' }];

test('positionals fill in order and defaults apply', () => {
  const r = parseCalibrationArgs(['/repo', 'out.json'], P, { defaultWorkers: 4 });
  assert.deepEqual(r, { values: { root: '/repo', output: 'out.json', count: '32' }, workers: 4, outputDefaulted: false });
});
test('--workers is accepted anywhere, in both spellings, and removed from the positionals', () => {
  assert.equal(parseCalibrationArgs(['--workers', '12', '/repo'], P, { defaultWorkers: 4 }).workers, 12);
  const r = parseCalibrationArgs(['/repo', 'out.json', '--workers=2', '5'], P, { defaultWorkers: 4 });
  assert.equal(r.workers, 2);
  assert.equal(r.values.count, '5');
});
test('outputDefaulted is true only when no output positional was given', () => {
  assert.equal(parseCalibrationArgs([], P, { defaultWorkers: 4 }).outputDefaulted, true);
  assert.equal(parseCalibrationArgs(['/repo'], P, { defaultWorkers: 4 }).outputDefaulted, true);
  assert.equal(parseCalibrationArgs(['/repo', 'o.json'], P, { defaultWorkers: 4 }).outputDefaulted, false);
});
test('rejects workers outside 1..64', () => {
  for (const bad of ['0', 'abc', '65', '-1', '2.5']) {
    assert.throws(() => parseCalibrationArgs(['--workers', bad], P, { defaultWorkers: 4 }), /between 1 and 64/);
  }
  assert.throws(() => parseCalibrationArgs(['--workers'], P, { defaultWorkers: 4 }), /between 1 and 64/);
});
