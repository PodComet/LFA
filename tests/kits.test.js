const test = require('node:test');
const assert = require('node:assert/strict');
const { getKit, renderKit, contrast, VARIANTS } = require('../lib/kits');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const league = require('./fixtures/runtime/league.json');

test('every club has three different designs, readable numbers and a contrasting option', () => {
  for (const team of league.teams) {
    const kits = VARIANTS.map(v => getKit(team, v));
    assert.equal(new Set(kits.map(k => k.base + k.pattern)).size, 3, team.name);
    assert.ok(kits.every(k => contrast(k.base, k.ink) >= 4.5), team.name);
    assert.ok(kits.slice(1).some(k => contrast(k.base, kits[0].base) >= 2), team.name);
  }
});

test('club IDs keep their design after a rename; colour edits still apply', () => {
  const team = { id: 'club_4eb0c508-42e8-475c-8071-1166011f7a5c', name: 'Concinia Girr', colors: { primary: '#008080', secondary: '#ff69b4' } };
  for (const v of VARIANTS) {
    const before = getKit(team, v), after = getKit({ ...team, name: 'Renamed Club' }, v);
    assert.equal(after.pattern, before.pattern);
    assert.equal(after.base, before.base);
  }
  assert.equal(getKit({ ...team, colors: { primary: '#123456' } }).base, '#123456');
  assert.equal(getKit({ ...team, id: undefined }).pattern, getKit(team).pattern);
});

test('new clubs and incomplete legacy records get stable valid kits without data mutation', () => {
  for (const team of [{}, { name: 'New Club' }, { id: 'new-123', colors: { primary: '#abc', secondary: '#fff' } }]) {
    const before = JSON.stringify(team);
    for (const v of VARIANTS) {
      assert.deepEqual(getKit(team, v), getKit(structuredClone(team), v));
      assert.match(getKit(team, v).base, /^#[a-f0-9]{6}$/);
      assert.doesNotMatch(renderKit(team, v), /undefined|NaN/);
    }
    assert.equal(JSON.stringify(team), before);
  }
});

test('untrusted names and colours cannot insert SVG markup or external resources', () => {
  const svg = renderKit({ name: '</title><script>alert(1)</script>', abbreviation: '<img', colors: { primary: 'url(https://example.org)', secondary: '#fff" onload="x' } });
  assert.doesNotMatch(svg, /<script|<img|onload=|https:\/\/example/);
  assert.match(svg, /&lt;\/title&gt;/);
});

test('multiple renders have isolated SVG references, including front and back', () => {
  const svgs = VARIANTS.flatMap(v => ['front', 'back'].map(view => renderKit(league.teams[0], v, { view })));
  const allIds = svgs.flatMap(svg => [...svg.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  assert.equal(new Set(allIds).size, allIds.length);
  for (const svg of svgs) for (const ref of svg.matchAll(/url\(#([^)]*)\)/g)) assert.ok(svg.includes(`id="${ref[1]}"`));
});

test('the installed canvas renderer can create a photographic kit reference', async () => {
  const canvas = createCanvas(600, 858), ctx = canvas.getContext('2d');
  const svg = renderKit(league.teams[0], 'home', { width: 600 });
  const image = await loadImage(Buffer.from(svg));
  assert.equal(image.width, 600); assert.equal(image.height, 858);
  ctx.drawImage(image, 0, 0);
  assert.ok(canvas.toBuffer('image/png').length > 10000);
  assert.ok(ctx.getImageData(300, 300, 1, 1).data[3] > 0);
});
