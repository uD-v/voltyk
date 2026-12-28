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
test('мова скетчів', () => {
  for (const [b, want, pre] of [['int x=32767; x++; Serial.print(x);', '-32768'], ['Serial.print(1000*60);', '-5536'], ['Serial.print(7/2); Serial.print(7/2.0);', '33.50'], ['int a[3]={1,2,3}; int s=0; for(int v=0;v<3;v++) s+=a[v]++; Serial.print(s); Serial.print(a[0]);', '62'], ['String s="ab"; s+=5; s.toUpperCase(); Serial.print(s+1.5);', 'AB51.50'], ['Serial.print(fib(10));', '55', 'int fib(int n){return n<2?n:fib(n-1)+fib(n-2);}'], ['Serial.print(SQ(3+1)); Serial.print(255,HEX);', '16FF', '#define SQ(x) ((x)*(x))'], ['unsigned long t=millis(); Serial.print(t-5>1000);', '1']]) assert.equal(sketch(b, pre), want, b);
  assert.match(sketch('int x=5'), /^ERR \d+: Бракує крапки з комою/); assert.match(sketch('digtalWrite(1,1);'), /Невідома функція/); assert.match(sketch('int a[2]; a[5]=1;'), /Вихід за межі масиву/);
});
