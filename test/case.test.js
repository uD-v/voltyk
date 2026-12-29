// Корпуси: замкнені тіла, деталі всередині, отвори навпроти USB, нарізка.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

vm.runInThisContext(readFileSync(new URL('../public/vendor/three.min.js', import.meta.url), 'utf8'));
for (const f of ['cpp', 'sim', 'examples', 'case']) await import(`../public/js/${f}.js`);
const B = globalThis.Bench, K = globalThis.Case, proj = (n, c) => ({ ...B.make(B.EX.find(e => e.name === n)), case: c });
// кожне ребро має рівно одне зустрічне: поверхня замкнена й нормалі дивляться назовні
function closed(solid) {
  const m = K.mesh([solid]), k = p => p.map(v => Math.round(v * 1e4)).join(), e = new Map(); let vol = 0;
  for (let i = 0; i < m.length; i += 3) { const [a, b, c] = [m[i], m[i + 1], m[i + 2]]; vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const x = k(p) + '>' + k(q), y = k(q) + '>' + k(p); e.set(x, (e.get(x) || 0) + 1); e.set(y, (e.get(y) || 0) - 1); } }
  return vol > 0 && [...e.values()].every(v => v === 0);
}

test('усі форми з усіма схемами: тіла замкнені, деталі влазять', () => {
  for (const ex of B.EX) for (const shape of Object.keys(K.SHAPES)) for (const lid of ['screw', 'snap']) {
    const pl = K.plan(proj(ex.name, { shape, lid, vent: 1 })), n = `${ex.name}, ${shape}, ${lid}`;
    for (const s of [...pl.base, ...pl.lidS]) assert.ok(closed(s), n);
    assert.deepEqual(pl.issues.filter(i => i.sev && !/стіл принтера/.test(i.m)), [], n);
  }
});

test('отвір під USB стоїть навпроти роз’єму, STL має правильний розмір', () => {
  const pl = K.plan(proj('Паяна мелодія', { shape: 'box' })), c = pl.cuts.find(q => q.id === 'e'); assert.ok(c && pl.ports[0].y > c.y0 && pl.ports[0].y < c.y1);
  const b = new DataView(K.stl(pl, 'lid')), n = b.getUint32(80, true); assert.equal(b.byteLength, 84 + n * 50); let lo = 1e9, w = 0; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const p = 84 + i * 50 + 12 + j * 12; lo = Math.min(lo, b.getFloat32(p + 8, true)); w = Math.max(w, Math.abs(b.getFloat32(p, true))); }
  assert.ok(Math.abs(lo) < 1e-4, 'кришка лежить на столі'); assert.ok(Math.abs(w - pl.w / 2) < 1e-3);
});

test('власні розміри, своя форма й попередження', () => {
  const p = { name: 'порожня', parts: [], wires: [], case: { shape: 'hex', w: 90, d: 70, h: 30 } }, pl = K.plan(p); assert.deepEqual([pl.w, pl.d, pl.h], [90, 70, 30]); assert.equal(pl.issues.length, 0);
  assert.ok(K.plan(proj('Кнопка', { w: 60 })).issues.some(i => /Не влазить/.test(i.m))); assert.ok(K.plan(proj('Кнопка', { h: 12 })).issues.some(i => /висота/.test(i.m)));
  const bow = [[-0.5, -0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, 0.5]]; assert.equal(K.clean({ shape: 'own', pts: bow }).pts, null); assert.equal(K.clean({ shape: 'own', pts: [[0, -9], [0.5, 0.5], [-0.5, 0.5]] }).pts[0][1], -0.5);
  const c = K.clean({ shape: '<b>', color: 'javascript:', t: 1e9, at: { x: { on: 'evil', x: 1e9, z: 2, r: 7 } } }); assert.deepEqual([c.shape, c.t, c.at.x], ['box', 5, { r: 3, x: 300, z: 2 }]); assert.ok(!(c.color in { 'javascript:': 1 }));
});

test('нарізка: час і вага близькі до справжнього слайсера', () => { // еталон: PrusaSlicer, шар 0,2 мм, 15 %, ті самі швидкості: 158 хв, 36,4 г
  const pl = K.plan({ name: '', parts: [], wires: [], case: { w: 100, d: 60, h: 30, vent: 0, plate: 'base' } }), s = K.slicer(pl), it = s.total(); let r; while (!(r = it.next()).done); const v = r.value;
assert.equal(s.n, 140); assert.ok(Math.abs(v.time / 60 / 158 - 1) < 0.15, `час ${v.time / 60}`); assert.ok(Math.abs(v.grams / 36.4 - 1) < 0.15, `вага ${v.grams}`);
});

test('готові корпуси: замкнені, без помилок, шайба за кресленням', () => {
  for (const m of K.LIB) for (const fix of [0, 1]) { const pl = K.plan(proj(m.ex, { ...m.c, fix })); assert.deepEqual(pl.issues.filter(i => i.sev), [], m.n); for (const k in pl.prt) for (const s of pl.prt[k].s) assert.ok(closed(s), m.n + k); }
  const pl = K.plan(proj('Голосовий асистент', { kit: 'puck' })), box = k => { const v = K.mesh(pl.prt[k].s); return [0, 1, 2].flatMap(i => [Math.min(...v.map(q => q[i])), Math.max(...v.map(q => q[i]))]).map(q => +q.toFixed(2)); };
  assert.equal(pl.pos.size, 5); assert.deepEqual(box('base'), [-50, 50, 0, 28, -50, 50]); assert.deepEqual(box('deck').slice(2, 4), [21, 26.4]); assert.deepEqual(box('lid').slice(2, 4), [24.5, 42]); assert.deepEqual(box('win'), [-34.8, 34.8, 40.4, 42, -34.8, 34.8]);
});

test('шайба: дрібну деталь можна переставити, але не на зайняте місце', () => {
  const mk = at => { const p = proj('Голосовий асистент', { kit: 'puck', at: { x0: at } }); p.parts.push({ id: 'x0', type: 'cap', x: 60, z: 40, r: 0, props: {} }); return K.plan(p); }, ok = mk({ x: -28, z: 5, r: 0 }), bad = mk({ x: 0, z: 20, r: 0 });
  assert.equal(ok.cl.find(c => c.id === 'x0').x, -28); assert.deepEqual(ok.issues.filter(i => i.sev), []); assert.ok(bad.issues.some(i => i.id === 'x0' && i.sev)); assert.ok(!ok.cl.find(c => c.type === 'esp32s3').free);
});

test('матове кільце й своя форма', () => {
  const pl = K.plan(proj('Веселкове кільце', { shape: 'box', dif: 1 })); assert.equal(pl.glow.length, 1); assert.ok(pl.prt.win); for (const s of [...pl.lidS, ...pl.prt.win.s]) assert.ok(closed(s));
  const own = K.plan(proj('Паяна мелодія', { shape: 'own', pts: [[-0.5, 0.5], [0.3, -0.5], [0.5, -0.5], [0.5, 0.15]] })); assert.ok(own.w <= 220 && own.d <= 220); assert.deepEqual(own.issues.filter(i => i.sev), []);
});

test('шайба: дрібні деталі всередині, кільце на 16 пояснено', () => {
  const p = proj('Голосовий асистент', { kit: 'puck' }), add = (id, type) => p.parts.push({ id, type, x: 60, z: 40, r: 0, props: {} }); p.parts.find(q => q.id === 'n').type = 'neo16'; for (const [i, t] of ['res', 'cap', 'res', 'ccap'].entries()) add('x' + i, t); add('y', 'lcd');
  const pl = K.plan(p); for (let i = 0; i < 4; i++) assert.ok(pl.pos.has('x' + i), 'x' + i); assert.ok(!pl.pos.has('n') && !pl.pos.has('y')); assert.ok(pl.issues.some(i => i.id === 'n' && /66,6/.test(i.m))); assert.ok(pl.issues.some(i => i.id === 'y'));
});
