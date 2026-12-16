const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const common = require('../engine/lib/common');
const { mulberry32 } = require('../lib/faces');

const { roundY, getRandomNumberY, getRandomNumber, chance } = common;

function gridFractions(n) {
  const r = mulberry32(99500);
  const out = [];
  for (let i = 0; i < n; i++) out.push(Math.floor(r() * 600 * 1048576) / 1048576);
  return out;
}

// Runs fn with Math.random returning u, returns the result and the call count; always restores Math.random.
function withDie(u, fn) {
  const saved = Math.random;
  let calls = 0;
  Math.random = () => {
    calls++;
    return u;
  };
  try {
    return { result: fn(), calls };
  } finally {
    Math.random = saved;
  }
}

test('check 1: roundY is the same from both ends of a 600 pitch, halves go to even, never -0', () => {
  for (let k = -400; k <= 5200; k++) {
    const y = k / 8;
    assert.equal(roundY(600 - y), 600 - roundY(y), `y ${y}`);
  }
  for (const y of gridFractions(10000)) assert.equal(roundY(600 - y), 600 - roundY(y), `y ${y}`);
  assert.deepEqual([roundY(2.5), roundY(3.5), roundY(-2.5), roundY(56.99999999999999)], [2, 4, -2, 57]);
  assert.ok(!Object.is(roundY(-0.4), -0) && !Object.is(roundY(-0.5), -0));
});

test('check 2: getRandomNumberY draws roundY(min) + floor(u * n), one Math.random call', () => {
  const ranges = [
    [-16.7, 16.7],
    [-16.4, 16.4],
    [0, 120],
    [480, 600],
    [2, 2],
    [-3, 3],
    [0.3, 0.4],
  ];
  for (const [min, max] of ranges) {
    for (const u of [0, 0.2, 0.5, 0.999999]) {
      const { result, calls } = withDie(u, () => getRandomNumberY(min, max));
      assert.equal(
        result,
        roundY(min) + Math.floor(u * (roundY(max) - roundY(min) + 1)),
        `${min}..${max} u ${u}`
      );
      assert.equal(calls, 1);
    }
  }
  for (const [min, max] of [
    [0, 120],
    [2, 2],
    [-3, 3],
    [5, 1],
  ]) {
    for (const u of [0, 0.2, 0.5, 0.999999]) {
      assert.equal(
        withDie(u, () => getRandomNumberY(min, max)).result,
        withDie(u, () => getRandomNumber(min, max)).result,
        `whole ${min}..${max} u ${u}`
      );
    }
  }
});

test('chance(p) is u < p with one Math.random call', () => {
  for (const [p, want] of [
    [0.3, false],
    [0.31, true],
  ]) {
    const { result, calls } = withDie(0.3, () => chance(p));
    assert.equal(result, want, `p ${p}`);
    assert.equal(calls, 1);
  }
});

test('check 13: the engine draws only through common', () => {
  const dir = path.join(__dirname, '..', 'engine');
  const files = [
    path.join(dir, 'engine.js'),
    ...fs
      .readdirSync(path.join(dir, 'lib'))
      .filter((f) => f.endsWith('.js') && f !== 'common.js')
      .map((f) => path.join(dir, 'lib', f)),
  ];
  assert.ok(files.length >= 10, `${files.length} files`);
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const name = path.basename(f);
    assert.ok(!/Math\.random/.test(src), `${name} calls Math.random`);
    assert.ok(
      !/\{[^}]*\b(getRandomNumber|getRandomNumberY|chance)\b[^}]*\}\s*=\s*(common|require\(\s*[`'"]\.{1,2}\/(lib\/)?common[`'"]\s*\))/.test(
        src
      ),
      `${name} destructures a draw helper out of common`
    );
  }
});
