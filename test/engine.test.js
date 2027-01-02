import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/js/cpp.js';
import '../public/js/sim.js';
import '../public/js/examples.js';
const B = globalThis.Bench, D = B.DEFS;

const sketch = (body, pre = '') => { const sim = new B.Sim({ parts: [{ id: 'u', type: 'uno', x: 0, z: 0, r: 0, props: { usb: 1 }, code: `${pre}\nvoid setup(){Serial.begin(9600);${body}}\nvoid loop(){}` }], wires: [] }); let out = ''; sim.onSerial = (p, s) => { out += s; }; if (!sim.start()) return `ERR ${sim.errs[0].line}: ${sim.errs[0].m}`; sim.step(50); return out; };
test('усі готові схеми збираються й працюють без зауважень', () => {
  for (const ex of B.EX) { const p = B.make(ex); assert.deepEqual(B.check(p), [], ex.name); const s = new B.Sim(p); assert.ok(s.start(), ex.name + JSON.stringify(s.errs)); s.step(2500); assert.deepEqual([...s.warns.values()].map(w => w.m), [], ex.name); }
});
test('світлодіод: струм із резистором і без нього', () => {
  const p = B.make(B.EX[0]), s = new B.Sim(p); s.start(); s.step(300); const l = p.parts.find(q => q.id === 'l'); assert.ok(l.s.di > 0.01 && l.s.di < 0.014);
  const bare = { parts: [{ id: 'v', type: 'bat9', x: 0, z: 0, r: 0, props: {} }, { id: 'l', type: 'led', x: 20, z: 0, r: 0, props: { c: 'red' } }], wires: [{ id: 'a', a: ['v', 0], b: ['l', 0] }, { id: 'b', a: ['v', 1], b: ['l', 1] }] }, t = new B.Sim(bare); t.start(); t.step(500); assert.ok(bare.parts[1].s.burnt);
});
test('припій з’єднує, без нього контакту немає', () => { const p = B.make(B.EX.find(e => e.name === 'Паяний ліхтарик')), on = () => { const s = new B.Sim(p); s.start(); s.step(300); return p.parts.find(q => q.type === 'led').s.lum > 0.3; }; assert.ok(on()); p.solder = p.solder.filter(s => !(s[1] === D.pcb.pi.F13)); assert.ok(!on()); });
test('плата без USB живиться від VIN', () => { const m = (w) => { const p = { parts: [{ id: 'u', type: 'uno', x: 0, z: 0, r: 0, props: { usb: 0 }, code: B.DEFAULT }, { id: 'v', type: 'bat9', x: 50, z: 0, r: 0, props: {} }], wires: w ? [{ id: 'a', a: ['v', 0], b: ['u', D.uno.pi.VIN] }, { id: 'b', a: ['v', 1], b: ['u', D.uno.pi.GND] }] : [] }, s = new B.Sim(p); s.start(); s.step(100); return p.parts[0].s.pw; }; assert.equal(m(false), false); assert.equal(m(true), true); });
test('ESP32-S3: піни, АЦП і вбудований RGB', () => {
  const ex = B.EX.find(e => e.name.startsWith('ESP32-S3')), p = B.make(ex), s = new B.Sim(p); s.start(); s.step(200); const e = p.parts.find(q => q.type === 'esp32s3'), c = e.s.rgb; assert.equal(c.reduce((a, b) => a + b), 255); p.parts.find(q => q.type === 'pot').props.v = 5; s.step(200); assert.notDeepEqual(e.s.rgb, c);
  const run = body => { const o = { parts: [{ id: 'e', type: 'esp32s3', x: 0, z: 0, r: 0, props: { usb: 1 }, code: `#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel px(1, 48, NEO_GRB);\nvoid setup(){${body}}\nvoid loop(){}` }], wires: [] }, t = new B.Sim(o); assert.ok(t.start(), JSON.stringify(t.errs)); t.step(50); return [o.parts[0].s.rgb, [...t.warns.values()].map(w => w.m).join()]; };
  assert.deepEqual(run('px.begin(); px.setPixelColor(0, 10, 20, 30); px.show();')[0], [10, 20, 30]); assert.deepEqual(run('pinMode(LED_BUILTIN, OUTPUT); digitalWrite(LED_BUILTIN, HIGH);')[0], [255, 255, 255]); assert.match(run('pinMode(26, OUTPUT);')[1], /Немає виводу з номером 26/);
});
test('I2S: мелодія доходить до динаміка, мікрофон до скетчу', () => {
  const p = B.make(B.EX.find(e => e.name === 'Мелодія через I2S')), s = new B.Sim(p); let n = 0, cross = 0, last = 0, peak = 0; s.onAudio = (id, f, rate) => { assert.equal(rate, 16000); for (const v of f) { if (n < 4000) { if (last <= 0 && v > 0) cross++; last = v; } n++; peak = Math.max(peak, Math.abs(v)); } }; s.start(); s.step(1000);
  assert.ok(Math.abs(n - 16000) < 1000, 'секунда звуку: ' + n); assert.ok(Math.abs(cross / 0.25 - 523) < 12, 'перша нота: ' + cross / 0.25); assert.ok(peak > 0.2 && peak < 0.3); assert.match(p.parts.find(q => q.type === 'speaker').s.info, /гучність/);
  const m = B.make(B.EX.find(e => e.name === 'Шумомір')), t = new B.Sim(m); let out = ''; t.onSerial = (_, x) => { out += x; }; const mic = m.parts.find(q => q.type === 'inmp441'); mic.props.src = 'tone'; mic.props.a = 40; t.start(); t.step(500); const v = out.trim().split('\n').map(Number).pop(); assert.ok(Math.abs(v - 0.2 * 32767) < 250, 'пік ' + v);
  const lr = m.wires.find(w => B.DEFS.bb830.pins[w.a[1]].n === 'a32'); lr.b[1] = B.DEFS.bb830.pi['T+33']; t.stop(); t.start(); t.step(300); assert.match([...t.warns.values()].map(w => w.m).join(), /правому каналі/);
});
test('резистор: смуги, допуск; конденсатор: заряд', () => {
  const b = (r, tol, bands) => B.bands({ r, tol, bands }); assert.deepEqual(b(220, 5, 4).l, [2, 2, 1, 10]); assert.deepEqual(b(4700, 1, 5).l, [4, 7, 0, 1, 1]); assert.deepEqual(b(0.47, 10, 4).l, [4, 7, 11, 11]); assert.deepEqual(b(1e6, 0.1, 6).l, [1, 0, 0, 4, 7, 1]); assert.equal(b(237, 5, 4).shown, 240); assert.deepEqual(b(999.9, 5, 4).l, [1, 0, 2, 10]); assert.deepEqual(b(1e8, 5, 5).l, [1, 0, 0, 6, 10]);
  for (const tol of [10, 1]) for (let i = 0; i < 200; i++) assert.ok(Math.abs(B.realR({ id: 'n' + i, props: { r: 100, tol } }) - 100) <= tol);
  const p = { parts: [{ id: 'v', type: 'bat9', x: 0, z: 0, r: 0, props: {} }, { id: 'r', type: 'res', x: 20, z: 0, r: 0, props: { r: 10000, tol: 0.1, bands: 5 } }, { id: 'c', type: 'cap', x: 40, z: 0, r: 0, props: { c: 33, v: 6.3 } }], wires: [{ id: 'a', a: ['v', 0], b: ['r', 0] }, { id: 'b', a: ['r', 1], b: ['c', 0] }, { id: 'd', a: ['c', 1], b: ['v', 1] }] }, s = new B.Sim(p); s.start(); s.step(330); assert.ok(Math.abs(p.parts[2].s.v - 9 * (1 - 1 / Math.E)) < 0.05, 'RC за одну сталу часу'); s.step(1500); assert.match([...s.warns.values()].map(w => w.m).join(), /розрахований на 6,3 В/);
});
test('мова скетчів', () => {
  for (const [b, want, pre] of [['int x=32767; x++; Serial.print(x);', '-32768'], ['Serial.print(1000*60);', '-5536'], ['Serial.print(7/2); Serial.print(7/2.0);', '33.50'], ['int a[3]={1,2,3}; int s=0; for(int v=0;v<3;v++) s+=a[v]++; Serial.print(s); Serial.print(a[0]);', '62'], ['String s="ab"; s+=5; s.toUpperCase(); Serial.print(s+1.5);', 'AB51.50'], ['Serial.print(fib(10));', '55', 'int fib(int n){return n<2?n:fib(n-1)+fib(n-2);}'], ['Serial.print(SQ(3+1)); Serial.print(255,HEX);', '16FF', '#define SQ(x) ((x)*(x))'], ['float f=1.5; if(f>1.2) Serial.print("a"); if(f<2.0) Serial.print("b"); if(f>=1.5) Serial.print("c");', 'abc'], ['unsigned long t=millis(); Serial.print(t-5>1000);', '1']]) assert.equal(sketch(b, pre), want, b);
  assert.match(sketch('int x=5'), /^ERR \d+: Бракує крапки з комою/); assert.match(sketch('digtalWrite(1,1);'), /Невідома функція/); assert.match(sketch('int a[2]; a[5]=1;'), /Вихід за межі масиву/);
});

test('кожен дріт паяють окремо, перегрітий вивід не проводить', () => {
  const p = B.make(B.EX.find(e => e.name === 'Паяна мелодія')), w = p.wires.find(q => q.a[0] === 'm' || q.b[0] === 'm'), say = () => B.check(p).map(c => c.m).join();
  assert.equal(say(), ''); p.wires.push({ id: 'x', a: [...w.a], b: [...w.b], c: '#000000', s: 0 }); assert.match(say(), /не припаяно/); p.wires.at(-1).s = 3; assert.equal(say(), '');
  p.burn = [[...w.a]]; assert.match(say(), /перегріто/); const N = B.netlist(p), q = i => N.by.get(i[0]); assert.notEqual(N.net(q(w.a), w.a[1]), N.net(q(w.b), w.b[1]));
  const old = { ...B.make(B.EX.find(e => e.name === 'Паяний ліхтарик')), sv: undefined }; old.wires.forEach(v => { delete v.s; }); old.parts.forEach(v => { delete v.l; }); B.settle(old); assert.equal(B.check(old).length, 0);
});

test('довідка про підключення є для кожної деталі й кожного виводу', async () => {
  await import('../public/js/info.js'); const I = globalThis.Info;
  for (const t in B.DEFS) for (const m of ['uno', 'nano', 'esp32', 'esp32s3', 'd1mini']) {
    const P = { parts: [{ id: 'm', type: m, x: 0, z: 0, r: 0, props: {} }, { id: 'q', type: t, x: 60, z: 0, r: 0, props: {} }], wires: [], solder: [] }, r = I.rows(P.parts[1], P);
    for (const q of r.list) assert.ok(q.use || typeof q.text === 'string' && q.text.length > 3, t + '.' + q.n); assert.ok(r.list.length); assert.doesNotMatch(I.html(P.parts[1], P), /undefined|null|NaN/, t);
  }
  for (const [m, b] of Object.entries(I.BRD)) for (const n of [b.sda, b.scl, b.v3, ...b.an, ...b.pwm, ...b.io, ...Object.values(b.i2s || {})]) assert.ok(n in B.DEFS[m].pi, m + '.' + n);
  const P = B.make(B.EX.find(e => e.name === 'Голосовий асистент')), r = I.rows(P.parts.find(p => p.id === 'n'), P); assert.match(r.list.find(q => q.n === 'DIN').on.join(), /ESP32-S3 18/);
});

test('інструкція є до кожної деталі, а кожен приклад коду запускається на кожній платі', async () => {
  await import('../public/js/info.js'); await import('../public/js/guide.js'); const G = globalThis.Guide; let n = 0;
  for (const m of ['uno', 'nano', 'esp32', 'esp32s3', 'd1mini']) for (const t in B.DEFS) {
    const P = { parts: [{ id: 'm', type: m, x: 0, z: 0, r: 0, props: { usb: 1 } }, ...(B.DEFS[t].mcu ? [] : [{ id: 'q', type: t, x: 60, z: 0, r: 0, props: { ...B.DEFS[t].def } }])], wires: [], solder: [], sv: 2 }, g = G.get(P.parts.at(-1), P);
    assert.ok(g.how && g.steps.length && g.expect, t); assert.doesNotMatch(JSON.stringify(g), /undefined|NaN/, m + t); if (!g.code) continue; n++; P.parts[0].code = g.code; const s = new B.Sim(P); s.onSerial = () => { }; assert.ok(s.start(), m + ' ' + t + JSON.stringify(s.errs)); s.step(300);
  }
  assert.ok(n > 150);
  const P = B.make(B.EX.find(e => e.name === 'Голосовий асистент')); assert.match(G.get(P.parts.find(p => p.id === 'n'), P).code, /strip\(COUNT, 18,/);
});

test('резистор паралельно світлодіоду помічає перевірка', () => {
  const pi = (id, t, n) => [id, B.DEFS[t].pi[n]], mk = w => B.check({ parts: [{ id: 'm', type: 'esp32s3', x: 0, z: 0, r: 0, props: { usb: 1 }, code: 'void setup(){} void loop(){}' }, { id: 'l', type: 'led', x: 60, z: 0, r: 0, props: { c: 'red' } }, { id: 'r', type: 'res', x: 70, z: 0, r: 0, props: { r: 220 } }], solder: [], sv: 2, wires: w.map(([a, b], i) => ({ id: 'w' + i, a, b, c: '#000000', s: 0 })) }).map(c => c.m).join(), M = n => pi('m', 'esp32s3', n), L = n => pi('l', 'led', n), R = n => pi('r', 'res', n);
  assert.match(mk([[M('3V3'), R('1')], [R('1'), L('+')], [R('2'), L('−')], [R('2'), M('GND')]]), /паралельно/); assert.equal(mk([[M('3V3'), R('1')], [R('2'), L('+')], [L('−'), M('GND')]]), '');
});
test('в отворі макетки один вивід: ніжка чи дріт, не разом', () => {
  const D = B.DEFS;
  for (const ex of B.EX) { // у готових схемах жоден отвір не займають двоє
    const p = B.make(ex), hm = B.holeMap(p.parts), seen = new Map(), add = (k, who) => seen.set(k, [...(seen.get(k) || []), who]);
    for (const q of p.parts) if (D[q.type].plug) D[q.type].pins.forEach((pin, i) => { const k = B.pinPos(q, i).join(), h = hm.get(k); if (pin.x % 1 === 0 && h && !D[h.p.type].solder) add(k, q.id + '.' + i); });
    for (const w of p.wires) for (const e of [w.a, w.b]) { const q = p.parts.find(x => x.id === e[0]); if (q && D[q.type].board && !D[q.type].solder) add(B.pinPos(q, e[1]).join(), 'дріт ' + w.id); }
    assert.deepEqual([...seen].filter(([, v]) => v.length > 1), [], ex.name);
  }
  const p = B.make(B.EX[0]), busy = B.busyHoles(p), led = p.parts.find(q => q.type === 'led'), [x, z] = B.pinPos(led, 0);
  assert.ok(busy.has(x + ',' + z), 'ніжка світлодіода займає свій отвір');
  assert.ok(!B.busyHoles(p, led.id).has(x + ',' + z), 'без цієї деталі отвір вільний');
});
test('ESP32-S3 DevKitC: ряди виводів на 1 дюйм (10 отворів), тож на макетці вільний лише один крайній ряд', () => {
  const z = B.DEFS.esp32s3.pins.map(q => q.z);
  assert.equal(Math.max(...z) - Math.min(...z), 10);
});
