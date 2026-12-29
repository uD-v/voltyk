// Корпус: розкладка деталей у коробці, стінки, отвори, STL і нарізка на шари. Усе в міліметрах, без екрана.
((G) => {
  'use strict';
  const { DEFS, rot, pinPos, holeMap, plugged } = G.Bench, U = 2.54, W = 0.42, BED = 220, PAD = 3.4, FL = 2, LT = 2;
  // габарит деталі без дротів, у клітинках по 2,54 мм: x0, x1, z0, z1, y0, y1
  const SIZE = { uno: [-15.2, 13.9, -10.5, 10.4, 0.8, 5.72], nano: [-9.73, 9, -3.6, 3.6, -1.6, 4], esp32: [-10.94, 10.5, -6, 5, -1.6, 3.07], esp32s3: [-14.69, 13, -6, 5, -1.6, 3.25], d1mini: [-8.03, 6.5, -5.7, 4.7, -1.6, 3.07], bb400: [-15.5, 16.5, -10.5, 10.05, 0, 3.24], bb830: [-32, 33, -10.5, 10.05, 0, 3.24], pcb: [-13, 14, -10, 11, 0, 3.65], led: [-0.68, 1.68, -1.18, 1.18, -1.6, 5.28], rgb: [-1.13, 2.13, -1.18, 1.18, -1.6, 5.28], buzzer: [-2.3, 2.3, -2.3, 2.3, -1.6, 4.03], speaker: [-8, 8, -8, 8, 0, 6.45], max98357: [-3.8, 3.8, -8.53, 0.9, -1.6, 4.92], inmp441: [-3.4, 3.4, -3.4, 3.4, -1.6, 2.52], neo8: [-12.5, 12.5, -2.2, 2.2, 0.3, 1.61], neo16: [-13.5, 13.5, -13.5, 13.5, 0.3, 1.61], neo24: [-13, 13, -13, 13, 0.3, 1.61], lcd: [-17.6, 16.4, -7.1, 7.1, 0.8, 3.98], oled: [-5.5, 6, -5.7, 5.7, -1.6, 2.56], seg7: [-2.47, 2.47, -3.75, 3.75, -1.6, 3.56], button: [-1.75, 1.75, -1.25, 2.25, -1.6, 3.42], sw: [-2.2, 2.2, -0.8, 0.8, -1.6, 3.54], pot: [-3.2, 3.2, -4.15, 2.15, -1.6, 6.02], joy: [-7.45, 6.8, -5.2, 5.2, 0.3, 6.92], ldr: [-0.15, 2.15, -1.23, 1.23, -1.6, 3.06], ntc: [-0.13, 2.13, -0.55, 0.55, -1.6, 4.18], lm35: [-1.18, 1.18, -1.18, 0.8, -1.6, 5.1], dht: [-3.2, 3.2, -1.2, 2.54, -1.6, 10.8], sonar: [-8.35, 9.35, -8.9, 1.6, -0.6, 4.72], pir: [-6.3, 6.3, -4.7, 4.7, -1.6, 6.9], soil: [-4.5, 4.5, -13.1, 13, 0.35, 2.8], servo: [-6.4, 6.4, -2.4, 2.4, 0.05, 11.07], motor: [-5.5, 5.5, -4, 4, 0, 11.6], relay: [-11, 11, -5.25, 5.25, 0.3, 7.03], bat9: [-5.13, 5.13, -9.3, 10, 0.07, 6.83], bat3: [-6.3, 6.3, -13.2, 13.2, 0, 6.07], bat6: [-11.9, 11.9, -13.2, 13.2, 0, 6.07], liion: [-4.25, 4.25, -15.5, 15.5, 0, 7.49], res: [-2.12, 2.12, -0.76, 0.76, -1.6, 2.76], ccap: [-0.55, 1.55, -0.44, 0.45, -1.6, 3.55], cap: [-0.74, 1.74, -1.24, 1.24, -1.6, 5.09], diode: [-2.12, 2.12, -0.53, 0.53, -1.6, 2.43], npn: [-1.18, 1.18, -1.18, 0.8, -1.6, 5.1], mos: [-2.04, 2.04, -1.19, 0.92, -1.6, 8.84], ne555: [-1.38, 2.38, -1.09, 2.09, -1.6, 2.1], hc595: [-4.38, 3.38, -1.09, 2.09, -1.6, 2.1] };
  // що має визирати крізь кришку: seat це висота, на якій до деталі прилягає кришка; c: коло [x, z, r], q: вікно [x, z, ширина, глибина]
  const leds = t => { const { neo: n, ring: [R, A] } = DEFS[t]; return Array.from({ length: n }, (_, i) => { const a = (A + i * 360 / n) * Math.PI / 180; return ['q', Math.cos(a) * R, Math.sin(a) * R, 2.2, 2.2, a]; }); };
  const grid = (R, s, r) => { const o = []; for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const x = (i + (j & 1) / 2) * s, z = j * s * 0.866; if (Math.hypot(x, z) < R) o.push(['c', x, z, r]); } return o; };
  const SHOW = {
    led: [2.46, [['c', 0.5, 0, 1.06]]], rgb: [2.46, [['c', 0.5, 0, 1.06]]], buzzer: [4.1, [['c', 0, 0, 0.6]]], speaker: [6.5, grid(6.6, 1.55, 0.5)], inmp441: [2.6, [['c', 0, 0, 0.5]]],
    neo8: [1.65, Array.from({ length: 8 }, (_, i) => ['q', -7.3 + i * 2.1, 0, 1.75, 2.1, 0])], neo16: [1.65, leds('neo16')], neo24: [1.65, leds('neo24')], lcd: [4, [['q', 1.4, 0, 26.2, 7.6, 0]]], oled: [2.6, [['q', 0.25, 0, 10, 6, 0]]], seg7: [1.8, [['q', 0, 0, 5.2, 7.8, 0]]],
    button: [2.2, [['c', 0, 0.5, 1.25]], 3.42], sw: [2.2, [['q', 0, 0, 2.6, 1, 0]], 3.5], pot: [2.85, [['c', 0, -1, 2.35]], 6], joy: [3.15, [['c', 1.8, 0, 3.25]], 6.9], ldr: [2.4, [['c', 1, 0, 1.25]]], dht: [2.4, [['q', 0, 0.68, 6.7, 4.1, 0]]],
    sonar: [0.78, [['c', -4.8, -4.9, 3.25], ['c', 5.8, -4.9, 3.25]]], pir: [2.55, [['c', 0, 0, 4.65]]], servo: [6.55, [['q', 0, 0, 9.4, 5.1, 0]]] };
  const TILT = { sonar: 1 }, OUT = { soil: 1, motor: 1 }, USB = { uno: [-15.2, 3.5, -5, 13, 12], nano: [-9.8, 2.7, 0, 12, 8], esp32: [-11, 2.6, -0.5, 12, 8], d1mini: [-8, 2.6, -0.5, 12, 8], esp32s3: [-14.6, 2.6, -3.1, 12, 8] };
  const UNO = [[-9.6, 9.3], [12.4, -6.9], [12.4, 6.4], [-10.1, -9.7]].slice(0, 3);

  /* ---------- форми ---------- */
  const ell = n => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 2 * Math.PI) / 2, Math.sin(i / n * 2 * Math.PI) / 2]);
  const SHAPES = {
    box: { name: 'Коробка', p: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], rad: 4 }, capsule: { name: 'Капсула', p: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], rad: 999 },
    round: { name: 'Кругла', p: ell(72), rad: 0, eq: 1 }, hex: { name: 'Шестикутна', p: [[-0.5, 0], [-0.25, -0.5], [0.25, -0.5], [0.5, 0], [0.25, 0.5], [-0.25, 0.5]], rad: 4, ar: 1.155 },
    oct: { name: 'Восьмикутна', p: [[-0.5, -0.27], [-0.32, -0.5], [0.32, -0.5], [0.5, -0.27], [0.5, 0.27], [0.32, 0.5], [-0.32, 0.5], [-0.5, 0.27]], rad: 3 },
    house: { name: 'Будиночок', p: [[-0.5, -0.16], [0, -0.5], [0.5, -0.16], [0.5, 0.5], [-0.5, 0.5]], rad: 3, off: 0.16 },
    cat: { name: 'Котик', p: [[-0.5, -0.5], [-0.2, -0.3], [0.2, -0.3], [0.5, -0.5], [0.5, 0.26], [0.3, 0.5], [-0.3, 0.5], [-0.5, 0.26]], rad: 5, off: 0.08 },
    own: { name: 'Своя форма', p: null, rad: 4 } };
  const PLAST = { pla: ['PLA', 1.24, 'Друкується найпростіше. М’якне при 60 °C, тож не лишайте на сонці в авто.', 205, 60], petg: ['PETG', 1.27, 'Міцніший і тримає до 80 °C. Трохи тягне нитки.', 235, 80], abs: ['ABS', 1.04, 'Тримає до 100 °C, але потрібен закритий принтер, інакше кути відклеяться.', 245, 100], tpu: ['TPU', 1.21, 'Гнучкий, як гума. Кришка на гвинтах триматиметься гірше.', 225, 50] };
  const COLORS = { '#e8702a': 'помаранчевий', '#1c56a6': 'синій', '#f3c93a': 'жовтий', '#2f9e5b': 'зелений', '#c9291f': 'червоний', '#eceae4': 'білий', '#2b2f37': 'графіт', '#8a5cc7': 'фіолетовий' };
  const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const polyD = (p, x, z) => { let m = 1e9; for (let i = 0; i < p.length; i++) m = Math.min(m, segD(x, z, p[i], p[(i + 1) % p.length])); return inside(p, x, z) ? m : -m; };
  const crossS = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  function simple(p) { for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length; j++) { if (!i && j === p.length - 1) continue; if (crossS(p[i], p[i + 1], p[j], p[(j + 1) % p.length])) return false; } return true; }
  function norm(p) { // додатний обхід, без повторів і точок на прямій
    let q = p.filter((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6; }); q = q.filter((b, i) => { const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length]; return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-9; }); return area(q) < 0 ? q.reverse() : q;
  }
  // контур зі скругленими кутами, зсунутий усередину на d; кількість точок не залежить від d
  function contour(p, R, d) {
    const n = p.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), n1 = [-(b[1] - a[1]) / l1, (b[0] - a[0]) / l1], n2 = [-(c[1] - b[1]) / l2, (c[0] - b[0]) / l2], dot = n1[0] * n2[0] + n1[1] * n2[1], cr = n1[0] * n2[1] - n1[1] * n2[0], turn = Math.atan2(cr, dot), k = 1 / (1 + dot), m = [(n1[0] + n2[0]) * k, (n1[1] + n2[1]) * k];
      const r = Math.min(R, Math.min(l1, l2) * 0.499 / Math.max(1e-6, Math.abs(Math.tan(turn / 2)))); if (Math.abs(turn) < 0.36 || r < 0.05) { out.push([b[0] + m[0] * d, b[1] + m[1] * d]); continue; }
      const s = Math.sign(turn), o = [b[0] + m[0] * r * s, b[1] + m[1] * r * s], q = r - d * s, seg = Math.max(3, Math.ceil(Math.abs(turn) / (Math.PI / 2) * (r > 12 ? 16 : 7)));
      for (let j = 0; j <= seg; j++) { if (q <= 0.02) { out.push([b[0] + m[0] * d, b[1] + m[1] * d]); continue; } const t = turn * j / seg, nx = n1[0] * Math.cos(t) - n1[1] * Math.sin(t), nz = n1[0] * Math.sin(t) + n1[1] * Math.cos(t); out.push([o[0] - nx * q * s, o[1] - nz * q * s]); }
    }
    return out;
  }
  const uniq = p => p.filter((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6; });
  const circle = (x, z, r, n = Math.max(16, Math.min(48, Math.round(r * 8)))) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 2 * Math.PI) * r, z + Math.sin(i / n * 2 * Math.PI) * r]);
  const rect = (x, z, w, d, a = 0) => { const c = Math.cos(a), s = Math.sin(a); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]); };
  const prism = (p, y0, y1, h = []) => ({ k: 'p', p: area(p) < 0 ? [...p].reverse() : p, h: h.map(q => area(q) > 0 ? [...q].reverse() : q), y0, y1 });

  /* ---------- деталі в коробці ---------- */
  function clusters(proj) { // макетка разом з усім, що в ній стоїть, це одна річ
    const hm = holeMap(proj.parts), up = new Map(proj.parts.map(p => [p.id, p.id])), f = i => up.get(i) === i ? i : f(up.get(i)), on = new Set();
    for (const p of proj.parts) if (DEFS[p.type].plug && plugged(p, hm)) { on.add(p.id); DEFS[p.type].pins.forEach((_, i) => { const h = hm.get(pinPos(p, i).join()); if (h) { const a = f(p.id), b = f(h.p.id); if (a !== b) up.set(a, b); } }); }
    const by = new Map(); for (const p of proj.parts) { const k = f(p.id); by.has(k) ? by.get(k).push(p) : by.set(k, [p]); }
    return [...by].map(([id, parts]) => {
      const one = parts.length === 1, t = one && TILT[parts[0].type], b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; const it = parts.map(p => ({ p, y: on.has(p.id) ? 3.3 : 0 }));
      for (const { p, y } of it) { const s = SIZE[p.type], q = [rot(s[0], s[2], p.r), rot(s[1], s[3], p.r)]; b[0] = Math.min(b[0], p.x + Math.min(q[0][0], q[1][0])); b[1] = Math.max(b[1], p.x + Math.max(q[0][0], q[1][0])); b[2] = Math.min(b[2], p.z + Math.min(q[0][1], q[1][1])); b[3] = Math.max(b[3], p.z + Math.max(q[0][1], q[1][1])); b[4] = Math.min(b[4], y + (on.has(p.id) ? 0 : s[4])); b[5] = Math.max(b[5], y + s[5]); }
      const main = parts.find(p => p.id === id) || parts[0]; return { id, parts: it, one, tilt: !!t, name: DEFS[main.type].name + (one ? '' : ' з деталями'), type: main.type, b, w: (b[1] - b[0]) * U, d: (b[3] - b[2]) * U, cx: (b[0] + b[1]) / 2, cz: (b[2] + b[3]) / 2, y0: b[4], h: (b[5] - b[4]) * U, mcu: it.find(q => USB[q.p.type]) };
    });
  }
  const defOn = c => !c.one ? 'floor' : OUT[c.type] ? 'out' : SHOW[c.type] ? 'lid' : 'floor';
  const dims = c => c.r & 1 ? [c.d, c.w] : [c.w, c.d];
  function shelf(list, gap) { // складаємо на полиці, шукаємо найменшу площу
    if (!list.length) return { w: 0, d: 0, at: [] }; let best = null; const sum = list.reduce((s, c) => s + (dims(c)[0] + gap) * (dims(c)[1] + gap), 0), mx = Math.max(...list.map(c => dims(c)[0]));
    const L = [...list].sort((a, b) => !!b.mcu - !!a.mcu || dims(b)[1] - dims(a)[1]);
    for (let k = 0; k < 26; k++) { const lim = Math.max(mx, Math.sqrt(sum) * (0.8 + k * 0.07)); let x = 0, z = 0, row = 0, w = 0; const at = []; for (const c of L) { const [a, b] = dims(c); if (x && (x + a > lim + 0.01 || c.mcu)) { x = 0; z += row + gap; row = 0; } at.push([c, x + a / 2, z + b / 2]); x += a + gap; row = Math.max(row, b); w = Math.max(w, x - gap); } const d = z + row, s = w * d * (1 + 0.25 * Math.max(0, Math.max(w / d, d / w) - 1.8)); if (!best || s < best.s) best = { s, w, d, at }; }
    best.at = best.at.map(([c, x, z]) => [c, x - best.w / 2, z - best.d / 2]); return best;
  }
  const DEF = { kit: '', fix: 0, dif: 0, shape: 'box', w: 0, d: 0, h: 0, rad: null, t: 2, lid: 'screw', vent: 1, color: '#e8702a', pts: null, at: {}, plate: 'base', lh: 0.2, fill: 15, mat: 'pla' };
  const own0 = [[-0.5, -0.5], [0.2, -0.5], [0.5, -0.2], [0.5, 0.5], [-0.5, 0.5]];
  function clean(o) { // налаштування з файлу або посилання
    const n = (v, a, b, d) => v !== null && v !== '' && Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d, c = { ...DEF, at: {} }; if (!o || typeof o !== 'object') return c;
    if (SHAPES[o.shape]) c.shape = o.shape; for (const k of ['w', 'd', 'h']) c[k] = +o[k] ? n(o[k], k === 'h' ? 8 : 20, 400, 0) : 0; c.rad = o.rad === null || o.rad === undefined ? null : n(o.rad, 0, 60, null); c.t = n(o.t, 1.2, 5, 2); if (o.lid === 'snap') c.lid = 'snap'; c.vent = +!!o.vent; if (COLORS[o.color]) c.color = o.color; if (KITS[o.kit]) c.kit = o.kit; c.fix = +!!o.fix; c.dif = +!!o.dif; if (['base', 'lid', 'both', 'deck', 'win'].includes(o.plate)) c.plate = o.plate; if ([0.12, 0.2, 0.28].includes(+o.lh)) c.lh = +o.lh; if ([10, 15, 25, 50].includes(+o.fill)) c.fill = +o.fill; if (PLAST[o.mat]) c.mat = o.mat;
    if (Array.isArray(o.pts)) { const p = o.pts.slice(0, 24).filter(q => Array.isArray(q)).map(q => [n(q[0], -0.5, 0.5, 0), n(q[1], -0.5, 0.5, 0)]); if (p.length > 2 && simple(p) && Math.abs(area(p)) > 0.05) c.pts = p; }
    if (o.at && typeof o.at === 'object') for (const k of Object.keys(o.at).slice(0, 200)) { const a = o.at[k]; if (!a || typeof a !== 'object') continue; const q = {}; if (['floor', 'lid', 'out'].includes(a.on)) q.on = a.on; if (Number.isFinite(+a.r)) q.r = +a.r & 3; if (Number.isFinite(a.x) && Number.isFinite(a.z)) { q.x = n(a.x, -300, 300, 0); q.z = n(a.z, -300, 300, 0); } Object.defineProperty(c.at, k, { value: q, enumerable: true, configurable: true, writable: true }); }
    return c;
  }

  function plan(proj) {
    const o = clean(proj.case); if (o.kit) return KITS[o.kit].plan(proj, o); const S = SHAPES[o.shape], t = o.t, issues = [], cl = clusters(proj); let base = norm(o.shape === 'own' ? o.pts || own0 : S.p);
    { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; base.forEach(([x, z]) => { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); }); base = base.map(([x, z]) => [(x - (a + b) / 2) / (b - a), (z - (c + d) / 2) / (d - c)]); }
    const rad = o.rad === null ? S.rad : o.rad;
    for (const c of cl) { const a = o.at[c.id] || {}; c.on = a.on === 'lid' && !(c.one && SHOW[c.type]) ? 'floor' : a.on || defOn(c); c.r = a.r || 0; c.set = a.x !== undefined ? [a.x, a.z] : null; }
    const flo = cl.filter(c => c.on === 'floor'), lid = cl.filter(c => c.on === 'lid'), inb = [...flo, ...lid];
    // коли на макетці є кнопки чи екран, над нею нічого не вішаємо
    const face = c => c.parts.some(q => SHOW[q.p.type]), Q = flo.some(face) && lid.length ? [shelf(inb, 6)] : [shelf(flo, 6), shelf(lid, 5)]; for (const q of Q) q.at.forEach(([c, x, z]) => { c.xx = c.x = c.set ? c.set[0] : x; c.zz = c.z = c.set ? c.set[1] : z; });
    let pole = [0, S.off || 0]; const shift = (w, d) => { if (pole[0] || pole[1]) for (const c of inb) if (!c.set) { c.x = c.xx + pole[0] * w; c.z = c.zz + pole[1] * d; } };
    // зовнішній розмір: найменший, у який усе влазить разом зі стійками під гвинти
    const M = t + PAD; let nw = 24, nd = 24; for (const c of inb) { const [w, d] = dims(c); nw = Math.max(nw, 2 * (Math.abs(c.x) + w / 2 + M)); nd = Math.max(nd, 2 * (Math.abs(c.z) + d / 2 + M)); }
    const mk = (w, d) => base.map(([x, z]) => [x * w, z * d]);
    const nPost = b => { if (o.lid !== 'screw') return []; const m = b.length > 24 ? [1, 3, 5, 7].map(k => Math.round(b.length * k / 8) % b.length) : b.map((_, i) => i).filter(i => { const a = b[(i + b.length - 1) % b.length], c = b[(i + 1) % b.length], v = b[i]; return (v[0] - a[0]) * (c[1] - v[1]) - (v[1] - a[1]) * (c[0] - v[0]) > 0; }); const st = m.length > 6 ? m.filter((_, i) => !(i % 2)) : m;
      return st.map(i => { const L = b.length, a = b[(i + L - 1) % L], v = b[i], c = b[(i + 1) % L], u = [a[0] - v[0], a[1] - v[1]], w = [c[0] - v[0], c[1] - v[1]], lu = Math.hypot(...u), lw = Math.hypot(...w), bi = [u[0] / lu + w[0] / lw, u[1] / lu + w[1] / lw], lb = Math.hypot(...bi) || 1; const oc = contour(b, rad, 0); let k = 0.5; while (k < 80) { const q = [v[0] + bi[0] / lb * k, v[1] + bi[1] / lb * k]; if (polyD(oc, q[0], q[1]) >= t + 2.5) return q; k += 0.25; } return null; }).filter(Boolean); };
    const hits = (c, ic, po) => { const [w, d] = dims(c), e = 0.6, cs = rect(c.x, c.z, w + e * 2, d + e * 2); if (cs.some(q => !inside(ic, q[0], q[1])) || ic.some(q => Math.abs(q[0] - c.x) < w / 2 + e && Math.abs(q[1] - c.z) < d / 2 + e)) return 'wall'; if (po.some(q => Math.hypot(Math.max(0, Math.abs(q[0] - c.x) - w / 2), Math.max(0, Math.abs(q[1] - c.z) - d / 2)) < 4)) return 'post'; return ''; };
    if (o.shape === 'own' && inb.length) { // деталі ставимо туди, де власна форма найширша
      const lw = Math.max(...Q.map(q => q.w), 10), ld = Math.max(...Q.map(q => q.d), 10), k = [(o.w || nw) / lw, (o.d || nd) / ld], p = base.map(([x, z]) => [x * k[0], z * k[1]]); let b = -1; for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) { const v = polyD(p, i / 42 * k[0], j / 42 * k[1]) - Math.hypot(i, j) * 1e-4; if (v > b) { b = v; pole = [i / 42, j / 42]; } } }
    const okBox = (w, d) => { shift(w, d); const b = mk(w, d), ic = contour(b, rad, t), po = nPost(b); return inb.every(c => !hits(c, ic, po)); };
    let tight = false, mw = nw, md = nd; if (S.eq && inb.length) mw = md = Math.max(nw, nd); if (inb.length) { const grow = cap => { const lim = v => cap ? Math.min(cap, v) : v; for (let i = 0; i < (cap ? 260 : 160); i++) { if (okBox(mw, md)) return true; if (cap && Math.min(mw, md) >= cap) return false; mw = lim(mw + 2); md = lim(md + 2 * (S.eq ? 1 : Math.max(0.5, Math.min(1.5, nd / nw)))); } return !cap; }; if (o.shape !== 'own') grow(0); else if (!grow(BED)) tight = !grow(BED + 50); } else { mw = 80; md = 60; }
    mw = Math.ceil(mw); md = Math.ceil(md); const w = o.w || mw, d = o.d || md, b0 = (shift(w, d), mk(w, d)), out = contour(b0, rad, 0), inn = contour(b0, rad, t), posts = nPost(b0);
    // висота: під кришкою мають поміститися і дно, і те, що висить на кришці
    const legs = c => (c.type === 'uno' && c.one ? 5 : 0.6) + (c.lift || 0), top = c => legs(c) + c.h, seatOf = p => SHOW[p.type] && SHOW[p.type][0], over = (a, b) => { const [w1, d1] = dims(a), [w2, d2] = dims(b); return Math.abs(a.x - b.x) < (w1 + w2) / 2 + 0.5 && Math.abs(a.z - b.z) < (d1 + d2) / 2 + 0.5; };
    let need = 10; for (const c of flo) { let y = 0; for (const { p, y: e } of c.parts) { const s = seatOf(p) ?? SIZE[p.type][5]; y = Math.max(y, (e + s - c.y0) * U + legs(c)); } c.under = y; need = Math.max(need, y + 0.4); }
    for (const c of lid) { c.dep = (seatOf(c.parts[0].p) - c.y0) * U; need = Math.max(need, c.dep + 1); for (const f of flo) if (over(c, f)) need = Math.max(need, c.dep + top(f) + 1); }
    need = Math.ceil((need + FL + LT) * 2) / 2; const h = o.h || need, Hi = h - FL - LT, yL = FL + Hi; // yL: низ кришки
    // плату з кнопками й екранами піднімаємо стійками до самої кришки
    for (const c of flo) if (face(c) && !lid.some(q => over(c, q))) c.lift = Math.max(0, Hi - c.under - 0.4);
    const bad = new Set(), I = (id, m, sev = 1) => { issues.push({ id, m, sev }); if (sev) bad.add(id); };
    for (const c of inb) { const e = hits(c, inn, posts); if (e === 'wall') I(c.id, 'Не влазить: заходить у стінку. Посуньте або збільште корпус'); else if (e) I(c.id, 'Заважає стійці під гвинт. Посуньте або оберіть кришку на защіпці'); }
    for (const L of [flo, lid]) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if ((() => { const [w1, d1] = dims(L[i]), [w2, d2] = dims(L[j]); return Math.abs(L[i].x - L[j].x) < (w1 + w2) / 2 - 0.2 && Math.abs(L[i].z - L[j].z) < (d1 + d2) / 2 - 0.2; })()) I(L[i].id, `Стоїть на тому ж місці, що й «${L[j].name}»`);
    if (h < need - 0.01) I(null, `Замала висота: потрібно щонайменше ${need} мм`);
    // де опиняється кожна деталь: початок її координат, повороти
    const pos = new Map(); for (const c of inb) { c.yb = c.on === 'floor' ? FL + legs(c) - c.y0 * U : yL - seatOf(c.parts[0].p) * U; for (const { p, y } of c.parts) { const q = rot(p.x - c.cx, p.z - c.cz, c.r); pos.set(p.id, { x: c.x + q[0] * U, z: c.z + q[1] * U, y: c.yb + y * U, r: (p.r + c.r) & 3, tilt: c.tilt, on: c.on, c }); } }
    const place = (p, x, z) => { const k = pos.get(p.id), q = rot(x, z, k.r); return [k.x + q[0] * U, k.z + q[1] * U]; };

    /* отвори в кришці */
    const rgs = [], wins = []; for (const c of inb) for (const { p } of c.parts) { const s = SHOW[p.type]; if (!s) continue; const k = pos.get(p.id), lowTop = k.y + (s[2] || 0) * U, gap = yL - (k.y + s[0] * U), D = DEFS[p.type]; if (o.dif && D.ring) rgs.push({ id: p.id, x: k.x, z: k.z, r0: D.ring[0] * U - 3.6, r1: D.ring[0] * U + 3.6, a: D.ring[1] + k.r * 90, n: D.neo }); else for (const f of s[1]) { const [x, z] = place(p, f[1], f[2]); if (f[0] === 'c') wins.push({ x, z, r: f[3] * U + 0.15, id: p.id, poly: circle(x, z, f[3] * U + 0.15) }); else { const a = (f[5] || 0) + k.r * Math.PI / 2; wins.push({ x, z, r: Math.hypot(f[3], f[4]) / 2 * U, id: p.id, poly: rect(x, z, f[3] * U + 0.3, f[4] * U + 0.3, a) }); } }
      if (s[2] && lowTop < yL + LT - 1.3) I(p.id, 'До ручки не дістати: вона нижче кришки. Зменште висоту або закріпіть деталь на кришці', 0); else if (gap > 12) I(p.id, `Далеко від кришки (${Math.round(gap)} мм): крізь вікно погано видно`, 0); }
    const io = contour(b0, rad, 1.2), holes = [], keep = [], rings = [];
    for (const q of rgs) { if (circle(q.x, q.z, q.r1 + 1.5, 40).some(v => !inside(io, v[0], v[1])) || posts.some(v => Math.hypot(v[0] - q.x, v[1] - q.z) < q.r1 + 5)) { I(q.id, 'Матове кільце потрапляє на край кришки або на гвинт. Посуньте кільце до середини', 0); continue; } if (rings.some(v => Math.hypot(v.x - q.x, v.z - q.z) < v.r1 + q.r1 + 2)) { I(q.id, 'Матові кільця накладаються. Розсуньте кільця', 0); continue; } rings.push(q); }
    for (const q of wins) { if (rings.some(v => { const e = Math.hypot(v.x - q.x, v.z - q.z); return e + q.r > v.r0 - 1 && e - q.r < v.r1 + 1; })) { I(q.id, 'Віконце перетинає матове кільце, отвір пропущено', 0); continue; } if (q.poly.some(v => !inside(io, v[0], v[1])) || posts.some(v => Math.hypot(v[0] - q.x, v[1] - q.z) < q.r + 3)) { I(q.id, 'Віконце потрапляє на край кришки, отвір пропущено', 0); continue; } if (keep.some(v => v.poly.some(e => inside(q.poly, e[0], e[1])) || q.poly.some(e => inside(v.poly, e[0], e[1])))) continue; keep.push(q); holes.push(q.poly); }

    /* отвори у стінках */
    const O = uniqPair(out, inn), n = O.length; let st = 0; const cuts = []; const len = [0]; for (let i = 0; i < n; i++) { const a = O[i][0], b = O[(i + 1) % n][0]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const per = len[n];
    const atS = s => { s = (s % per + per) % per; let i = 0; while (i < n - 1 && len[i + 1] <= s) i++; const a = O[i][0], b = O[(i + 1) % n][0], k = (s - len[i]) / (len[i + 1] - len[i] || 1); return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], n: [(b[1] - a[1]) / (len[i + 1] - len[i] || 1), -(b[0] - a[0]) / (len[i + 1] - len[i] || 1)] }; };
    const ray = (x, z, dx, dz) => { let best = null; for (let i = 0; i < n; i++) { const a = O[i][0], b = O[(i + 1) % n][0], ex = b[0] - a[0], ez = b[1] - a[1], D = dx * ez - dz * ex; if (Math.abs(D) < 1e-9) continue; const u = ((a[0] - x) * ez - (a[1] - z) * ex) / D, v = ((a[0] - x) * dz - (a[1] - z) * dx) / D; if (u > 0 && v >= 0 && v <= 1 && (!best || u > best.u)) best = { u, s: len[i] + v * (len[i + 1] - len[i]) }; } return best; };
    const ports = []; const slot = (s, cw, y0, y1, id, r) => { y0 = Math.max(FL + 0.6, y0); y1 = Math.min(yL - 1.2, y1); if (y1 - y0 < 2) return false; const f = q => Math.abs(((s - q.s) % per + per * 1.5) % per - per / 2) < (cw + q.w) / 2 + 1.6; if (cuts.some(f)) return false; cuts.push({ s, w: cw, y0, y1, id, r }); return true; };
    for (const c of inb) if (c.mcu) { const { p } = c.mcu, q = USB[p.type], [x, z] = place(p, q[0], q[2]), k = pos.get(p.id), [dx, dz] = rot(-1, 0, k.r), h1 = ray(x, z, dx, dz); if (!h1) continue; const y = k.y + (q[1] + 0.2) * U; ports.push({ id: p.id, x, z, y, dx, dz, far: h1.u - t }); if (!slot(h1.s, q[3], y - q[4] / 2, y + q[4] / 2, p.id)) I(p.id, 'Для USB немає місця у стінці', 0); if (h1.u - t > 14) I(p.id, `USB далеко від стінки (${Math.round(h1.u - t)} мм): штекер не дістане без подовжувача`, 0); }
    if (cl.some(c => c.on === 'out')) { const h2 = ray(0, 0, 0, -1); if (h2) for (const k of [0, 14, -14, 28, -28]) if (slot(h2.s + k, 8, FL + 1, FL + 7, 'cable')) break; }
    if (o.vent && Hi > 14) { const vh = Math.min(16, Hi * 0.5), y0 = FL + Hi * 0.5 - vh / 2 + 1; let run = 0; for (let s = 2.5; s < per - 2; s += 5) { const q = atS(s); if (Math.abs(q.n[0]) < 0.7 && q.n[1] > -0.8) { run = 0; continue; } const e1 = atS(s - 2.6), e2 = atS(s + 2.6); if (Math.abs(e1.n[0] * e2.n[0] + e1.n[1] * e2.n[1]) < 0.96) { run = 0; continue; } if (posts.some(v => Math.hypot(v[0] - q.p[0], v[1] - q.p[1]) < 9)) continue; if (run++ % 12 > 8) continue; slot(s, 2, y0, y0 + vh, 'vent'); } }
    // початок розгортки ставимо там, де немає отвору
    for (let i = 0; i < n; i++) if (!cuts.some(c => Math.abs(((len[i] - c.s) % per + per * 1.5) % per - per / 2) < c.w / 2 + 0.4)) { st = i; break; }
    const ring = [...O.slice(st), ...O.slice(0, st)], s0 = len[st];
    const wall = { k: 'w', o: ring.map(q => q[0]), i: ring.map(q => q[1]), y0: 0, y1: yL, cut: cuts.map(c => { const s = ((c.s - s0) % per + per) % per; return { s0: s - c.w / 2, s1: s + c.w / 2, y0: c.y0, y1: c.y1 }; }) };

    /* тіла дна */
    const bs = [wall, prism(uniq(contour(b0, rad, t / 2)), 0, FL)], ls = []; for (const [x, z] of posts) bs.push(prism(circle(x, z, 3.6, 24), FL - 0.6, yL, [circle(x, z, 1.3, 16)]));
    const L = (x, z, sx, sz, y0, y1, a) => prism([[0, 0], [a, 0], [a, 1.6], [1.6, 1.6], [1.6, a], [0, a]].map(([u, v]) => [x + sx * u, z + sz * v]), y0, y1);
    const corners = (c, y0, y1, to) => { const [w, d] = dims(c), a = Math.min(7, Math.min(w, d) * 0.4), g = 0.4 + 1.6; if (Math.min(w, d) < 11) return; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = c.x + sx * (w / 2 + g), z = c.z + sz * (d / 2 + g); if (polyD(inn, x, z) < -t * 0.6) continue; to.push(L(x, z, -sx, -sz, y0, y1, a)); } };
    for (const c of flo) { if (c.type === 'uno' && c.one) { for (const [x, z] of UNO) { const q = place(c.parts[0].p, x, z); bs.push(prism(circle(q[0], q[1], 3.1, 24), FL - 0.6, FL + legs(c) + 0.8 * U - c.y0 * U, [circle(q[0], q[1], 1.3, 16)])); } } else { corners(c, FL - 0.6, FL + legs(c) + Math.min(7, Math.max(4, c.h * 0.4)), bs); const [w, d] = dims(c), a = Math.min(7, Math.min(w, d) * 0.4); if (c.lift > 0.3) for (const sx of [-1, 1]) for (const sz of [-1, 1]) bs.push(prism(rect(c.x + sx * (w - a) / 2, c.z + sz * (d - a) / 2, a, a), FL - 0.6, FL + legs(c))); } }
    const scr = posts.map(q => circle(q[0], q[1], 1.7, 20)), win = []; if (!rings.length) ls.push(prism(uniq(out), yL, h, [...holes, ...scr])); else { // вставка лягає на поличку й чотири перемички, вони ж тримають середину
      const mid = p => rings.find(v => Math.hypot(p[0][0] - v.x, p[0][1] - v.z) < v.r0); ls.push(prism(uniq(out), yL, yL + 0.8, [...holes, ...scr, ...rings.flatMap(v => sectors(v.x, v.z, v.r0 + 1, v.r1 - 1))]), prism(uniq(out), yL + 0.4, h, [...holes.filter(p => !mid(p)), ...scr, ...rings.map(v => circle(v.x, v.z, v.r1, 96))])); for (const v of rings) { ls.push(prism(circle(v.x, v.z, v.r0, 96), yL + 0.4, h, holes.filter(p => mid(p) === v))); win.push(prism(circle(v.x, v.z, v.r1 - 0.2, 96), yL + 0.8, h, [circle(v.x, v.z, v.r0 + 0.2, 96)])); } } for (const c of lid) corners(c, yL - Math.min(6, Math.max(3, c.dep)), yL + 0.6, ls);
    if (o.lid === 'snap') ls.push(prism(uniq(contour(b0, rad, t + 0.2)), yL - 4, yL + 0.6, [uniq(contour(b0, rad, t + 1.8))]));
    if (tight && bad.size) I(null, 'Для цих деталей форма завузька навіть на весь стіл принтера. Розсуньте точки або приберіть частину деталей назовні'); if (Math.max(w, d) > BED) I(null, `Не влазить на стіл принтера ${BED} × ${BED} мм`); if (o.shape === 'own' && !simple(b0)) I(null, 'Контур перетинає сам себе');
    if (!inb.length && proj.parts.length) I(null, 'У корпусі порожньо: усі деталі зовні', 0);
    return { o, w, d, h, need, mw, md, rad, t, yL, Hi, out, inn, posts, cl, flo, lid, pos, ports, cuts, issues, bad, base: bs, lidS: ls, holes, glow: rings.map(v => ({ ...v, y: h })), prt: { base: { n: 'дно', a: 'дно', s: bs, y0: 0, y1: yL, w, d }, lid: { n: 'кришка', a: 'кришку', s: ls, y1: h, flip: 1, w, d }, ...(win.length ? { win: { n: 'вставка', a: 'вставку', s: win, y0: yL + 0.8, y1: h, w, d, ...CLEAR } } : {}) }, both: w + 6 <= (BED - 6) / 2 ? 'x' : d + 6 <= (BED - 6) / 2 ? 'z' : '', FL, LT };
  }
  const CLEAR = { col: '#e4f3ef', fill: 100, clear: 1 };
  function sectors(x, z, a, b) { // кільце, розрізане чотирма перемичками по 2 мм
    return [0, 1, 2, 3].map(k => { const f = (r, t0, t1) => Array.from({ length: 13 }, (_, i) => { const t = t0 + (t1 - t0) * i / 12; return [x + Math.cos(t) * r, z + Math.sin(t) * r]; }), q = k * Math.PI / 2 + Math.PI / 4, e = Math.PI / 2, i = Math.asin(1 / a), o = Math.asin(1 / b); return [...f(b, q + o, q + e - o), ...f(a, q + e - i, q + i)]; });
  }

  /* ---------- готовий корпус «шайба» для голосового асистента ----------
     Розміри з креслення власника: міліметри, z угору, перед дивиться в -Y. Тут x той самий, y це висота, z = -Y. */
  function puck(proj, o) {
    const issues = [], bad = new Set(), I = (id, m, sev = 0) => { issues.push({ id, m, sev }); if (sev) bad.add(id); }, cl = clusters(proj), pos = new Map(), ports = [];
    const PL = { esp32s3: { x: -1.27, z: -19.27, y: 13.4 - 1.5 * U, r: 2, on: 'floor' }, max98357: { x: 32, z: 9.75 + 3.8 * U, y: 6.4 - 1.5 * U, r: 0, on: 'floor' }, speaker: { x: 0, z: 20, y: 2.4 + 6.45 * U, r: 0, on: 'floor', eu: [Math.PI, 0, 0] }, inmp441: { x: -47.5 + 2.52 * U, z: 0, y: 12, r: 0, on: 'floor', eu: [0, 0, Math.PI / 2] }, neo24: { x: 0, z: 0, y: 23.4 - 0.3 * U, r: 0, on: 'deck' } };
    for (const c of cl) { c.r = (o.at[c.id] || {}).r || 0; const k = c.one && PL[c.type]; c.on = 'out'; if (!k || [...pos.values()].some(q => q.t === c.type)) { if (!c.one && c.parts.some(q => PL[q.p.type])) I(c.id, 'У шайбу деталі ставлять без макетки, на пайці. Приберіть макетку або візьміть готову схему'); continue; } c.on = k.on; c.r = 0; c.x = k.x; c.z = k.z; c.yb = k.y; c.kit = 1; pos.set(c.id, { ...k, t: c.type, c }); }
    // дрібниці, яких немає в кресленні, стають у вільні місця дна під полицею
    const SMALL = /^(res|cap|ccap|diode|npn|mos|ne555|hc595|lm35|ntc)$/, busy = [[-48, -40, -9.5, 9.5], [-38, 48, -33.2, -2.8], [21.5, 43, -2.8, 23]], rnd = [[0, 20, 22.6], [-6.9, -39.4, 4.4], [-30.6, 25.7, 4.4], [30.6, 25.7, 4.4]];
    const clash = (x0, x1, z0, z1) => Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)) > 46.8 || busy.some(b => x1 > b[0] && x0 < b[1] && z1 > b[2] && z0 < b[3]) || rnd.some(q => Math.hypot(Math.max(0, x0 - q[0], q[0] - x1), Math.max(0, z0 - q[1], q[1] - z1)) < q[2]), own = c => (o.at[c.id] || {}).x !== undefined;
    for (const c of cl.filter(c => !c.kit && c.one).sort((a, b) => own(b) - own(a) || b.w * b.d - a.w * a.d)) {
      let best = null; const fits = SMALL.test(c.type) && c.h < 18; if (fits && own(c)) { // сюди деталь поставили рукою
        const a = o.at[c.id], r = a.r || 0, [w, d] = r & 1 ? [c.d, c.w] : [c.w, c.d], k = Math.min(1, 46 / Math.max(1, Math.hypot(a.x, a.z))), x = a.x * k, z = a.z * k, e = [x - w / 2, x + w / 2, z - d / 2, z + d / 2]; if (clash(...e)) I(c.id, 'Тут уже щось стоїть або заважає стінка. Посуньте деталь на вільне місце', 1); best = { x, z, r, box: [e[0] - 0.8, e[1] + 0.8, e[2] - 0.8, e[3] + 0.8] };
      } else if (fits) for (const r of [0, 1]) { const [w, d] = [r ? c.d : c.w, r ? c.w : c.d]; for (let x = -45; x <= 45; x++) for (let z = -45; z <= 45; z++) { const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, s = Math.hypot(x + 31, z - 8); if (best && s >= best.s || clash(x0, x1, z0, z1)) continue; best = { s, x, z, r, box: [x0 - 0.8, x1 + 0.8, z0 - 0.8, z1 + 0.8] }; } }
      if (best) { busy.push(best.box); const p = c.parts[0].p, m = rot(p.x - c.cx, p.z - c.cz, best.r); Object.assign(c, { on: 'floor', r: best.r, x: best.x, z: best.z, kit: 1, free: 1 }); c.yb = 2.7 - c.y0 * U; pos.set(c.id, { x: best.x + m[0] * U, z: best.z + m[1] * U, y: c.yb, r: (p.r + best.r) & 3, on: 'floor', t: c.type, c }); }
      else if (c.type !== 'neo16' && !PL[c.type]) I(c.id, SMALL.test(c.type) ? 'Вільного місця в шайбі вже немає' : 'У шайбі для цієї деталі немає місця: корпус розрахований на один набір плат');
    }
    const has = t => [...pos].find(q => q[1].t === t), miss = Object.keys(PL).filter(t => !has(t)); if (miss.length) I(null, 'Бракує деталей: ' + miss.map(t => DEFS[t].name).join(', '));
    for (const c of cl) if (c.type === 'neo16' && c.on === 'out') I(c.id, 'Це кільце має 68 мм, а бортик усередині 66,6. Потрібне кільце на 24 світлодіоди, 66 мм');
    const e = has('esp32s3'), uz = -19.27 + 3.1 * U, slot = o.fix ? { z: uz, w: 13.5, h: 8, y: 17, r: 2 } : { z: -18, w: 11, h: 5.5, y: 16.6, r: 1.5 };
    if (e) { ports.push({ id: e[0], x: -1.27 + 14.6 * U, z: uz, y: 11.6 + 2.8 * U, dx: 1, dz: 0 }); if (!o.fix) I(e[0], `Отвір USB стоїть посередині плати, а роз’єм на ${num1(Math.abs(uz + 18))} мм убік: на DevKitC-1 їх два, ліворуч і праворуч від середини`); I(e[0], 'Плата на столі 28 мм завширшки, а напрямні розраховані на 25,4. Виміряйте свою: копії бувають ширші'); }
    if (has('neo24')) I(has('neo24')[0], 'Діаметр кільця 66 мм це оцінка. Виміряйте своє, бортик має всередині 66,6'); if (!o.fix) I(null, 'Середину кришки, диск 48 мм, тримає лише клей на вікні: перемичок у кресленні немає');
    /* дно */
    const R = 50, r = 47.6, H = 28, holes = [{ s: 1, ...slot }, { s: -1, z: 0, w: 3, h: 3, y: 12, r: 1.5 }], pairs = [], cut = [];
    for (let a = 90; a < 450; a += 1.5) pairs.push([a, [Math.cos(a * Math.PI / 180) * R, Math.sin(a * Math.PI / 180) * R], [Math.cos(a * Math.PI / 180) * r, Math.sin(a * Math.PI / 180) * r]]);
    for (const q of holes) { // отвір іде прямо вздовж осі X, тому пари точок стінки мають однакове z
      const zs = [], m = q.r > q.h / 2 - 0.01 ? 16 : 6; for (let i = 0; i <= m; i++) { const u = q.r * (1 - Math.cos(i / m * Math.PI / 2)); zs.push(u); if (m === 16) continue; } const Z = [...new Set([...zs.map(u => q.z - q.w / 2 + u), ...zs.map(u => q.z + q.w / 2 - u), ...Array.from({ length: 9 }, (_, i) => q.z + (q.w / 2 - q.r) * (i / 4 - 1))].map(v => +v.toFixed(5)))].sort((a, b) => a - b), dy = z => { const u = Math.min(z - q.z + q.w / 2, q.z + q.w / 2 - z); return u >= q.r ? q.h / 2 : q.h / 2 - q.r + Math.sqrt(Math.max(0, q.r * q.r - (q.r - u) ** 2)); };
      const pt = z => { const xo = Math.sqrt(R * R - z * z) * q.s, xi = Math.sqrt(r * r - z * z) * q.s; let a = Math.atan2(z, xo) * 180 / Math.PI; if (a < 90) a += 360; let b = Math.atan2(z, xi) * 180 / Math.PI; if (b < 90) b += 360; return [a, [xo, z], [xi, z], b]; }, P = Z.map(pt), lo = Math.min(...P.map(v => Math.min(v[0], v[3]))) - 0.4, hi = Math.max(...P.map(v => Math.max(v[0], v[3]))) + 0.4;
      for (let i = pairs.length - 1; i >= 0; i--) if (pairs[i][0] > lo && pairs[i][0] < hi) pairs.splice(i, 1); pairs.push(...P); q.st = Z.slice(1).map((z, i) => [P[i], P[i + 1], dy((z + Z[i]) / 2)]);
    }
    pairs.sort((a, b) => a[0] - b[0]); let s = 0; pairs.forEach((q, i) => { q.s = s; const b = pairs[(i + 1) % pairs.length]; s += Math.hypot(b[1][0] - q[1][0], b[1][1] - q[1][1]); }); for (const q of holes) for (const [a, b, h] of q.st) cut.push({ s0: Math.min(a.s, b.s), s1: Math.max(a.s, b.s), y0: q.y - h, y1: q.y + h });
    const C = (x, z, d, n) => circle(x, z, d / 2, n), grille = [C(0, 20, 3, 20)]; for (const [d, n] of [[8, 6], [16, 10], [24, 14], [32, 20]]) for (let i = 0; i < n; i++) grille.push(C(Math.cos(i / n * 2 * Math.PI) * d / 2, 20 + Math.sin(i / n * 2 * Math.PI) * d / 2, 2.4, 16));
    const posts = [[-6.9, -39.4], [-30.6, 25.7], [30.6, 25.7]], E = 0.5, box = (x, Y, w, d, y) => prism(rect(x, -Y, w, d), 2.4 - E, y);
    const base = [{ k: 'w', o: pairs.map(q => q[1]), i: pairs.map(q => q[2]), y0: 0, y1: H, cut }, prism(C(0, 0, 97.6, 180), 0, 2.4, grille), prism(C(0, 20, 44, 72), 2.4 - E, 8.4, [C(0, 20, 40.6, 72)]), ...posts.flatMap(([x, z]) => [prism(C(x, z, 8, 32), 2.4 - E, 21, [C(x, z, 2.6, 20)]), prism(C(x, z, 5, 24), 2.4 - E, 11)]), box(0, 31.7, 66, 2, 16.4), box(0, 4.3, 66, 2, 16.4), box(-36.2, 18, 2, 29.4, 16.4), ...[[24, -16], [40, -16], [24, -3.5], [40, -3.5]].map(([x, y]) => box(x, y, 3, 3, 6.4)), box(-45.4, 0, 4, 16, 5)];
    /* полиця, кришка, вікно */
    const deck = [prism(C(0, 0, 94.4, 180), 21, 23.4, [C(0, 0, 30, 60), ...posts.map(([x, z]) => C(x, z, 3.4, 24))]), prism(C(0, 0, 69.8, 180), 23, 26.4, [C(0, 0, 66.6, 180)])];
    const arc = (q, a, b) => Array.from({ length: 13 }, (_, i) => { const t = (a + (b - a) * i / 12) * Math.PI / 180; return [42 + Math.cos(t) * q, 34 + Math.sin(t) * q]; }), lid = [{ k: 'l', p: [[50, 28], ...arc(8, 0, 90), [35, 42], [35, 40.4], ...arc(6.4, 90, 0), [48.4, 28]], y0: 28, y1: 42 }, prism(C(0, 0, 48, 180), 40.4, 42), prism(C(0, 0, 97.6, 180), 28, 29.6, [C(0, 0, 91.6, 180)]), prism(C(0, 0, 94.8, 180), 24.5, 28.5, [C(0, 0, 91.6, 180)])];
    if (o.fix) for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, f = (q, w, d, y0, y1) => prism(rect(Math.cos(a) * q, Math.sin(a) * q, w, d, a), y0, y1); lid.push(f(29.5, 17, 2, 38.8, 40.4), f(22.2, 2.4, 2, 38.8, 41), f(36.8, 2.4, 2, 38.8, 41)); }
    const win = [prism(C(0, 0, 69.6, 180), 40.4, 42, [C(0, 0, 48.4, 180)])], G2 = { w: 100, d: 100 }, m = { mat: 'petg', fill: 20, walls: 3 };
    const prt = { base: { n: 'дно', a: 'дно', s: base, y0: 0, y1: H, ...G2, ...m }, deck: { n: 'полиця', a: 'полицю', s: deck, y0: 21, y1: 26.4, ...G2, ...m }, lid: { n: 'кришка', a: 'кришку', s: lid, y1: 42, flip: 1, ...G2, mat: 'pla', fill: 15, walls: 2 }, win: { n: 'вікно', a: 'вікно', s: win, y0: 40.4, y1: 42, w: 70, d: 70, mat: 'pla', walls: 2, ...CLEAR } };
    const n = has('neo24'); return { kit: 'puck', o, w: 100, d: 100, h: 42, need: 42, mw: 100, md: 100, rad: 0, t: 2.4, yL: H, Hi: 18.6, out: C(0, 0, 100, 96), inn: C(0, 0, 95.2, 96), posts, cl, flo: cl.filter(c => c.on === 'floor'), lid: [], pos, ports, cuts: [], issues, bad, base, lidS: lid, holes: [], both: '', FL: 2.4, LT: 1.6, prt, glow: n ? [{ id: n[0], x: 0, z: 0, r0: 24.2, r1: 34.8, a: 97.5, n: 24, y: 42 }] : [] };
  }
  const num1 = v => v.toFixed(1).replace('.', ','), KITS = { puck: { name: 'Голосовий асистент', plan: puck } };
  // бібліотека: корпус і схема, для якої він зроблений
  const LIB = [
    { n: 'Асистент', ex: 'Голосовий асистент', d: 'Шайба 100 × 42 мм: динамік у дні, мікрофон у стінці, матове кільце зверху. Чотири деталі.', c: { kit: 'puck', color: '#eceae4' } },
    { n: 'Метеодім', ex: 'ESP8266: Wi-Fi і термометр', d: 'Будиночок з екраном для температури.', c: { shape: 'house', color: '#1c56a6' } },
    { n: 'Ліхтарик', ex: 'Паяний ліхтарик', d: 'Капсула на защіпці, перемикач зверху.', c: { shape: 'capsule', lid: 'snap', vent: 0, color: '#f3c93a' } },
    { n: 'Співун', ex: 'Паяна мелодія', d: 'Котик із решіткою для динаміка.', c: { shape: 'cat', color: '#8a5cc7' } },
    { n: 'Нічник', ex: 'Веселкове кільце', d: 'Шестикутник із матовим кільцем світла.', c: { shape: 'hex', dif: 1, color: '#2b2f37' } },
    { n: 'Прилад', ex: 'Осцилограф на OLED', d: 'Коробка з вікном під екран і ручкою.', c: { shape: 'box', rad: 10, color: '#2f9e5b' } }];
  function uniqPair(a, b) { const r = []; for (let i = 0; i < a.length; i++) { const p = a[(i + 1) % a.length]; if (Math.hypot(a[i][0] - p[0], a[i][1] - p[1]) > 1e-6) r.push([a[i], b[i]]); } return r; }

  /* ---------- тіла → трикутники ---------- */
  const V2 = (x, y) => ({ x, y, equals(q) { return q.x === x && q.y === y; } });
  function triPrism(s, out) {
    const f = G.THREE.ShapeUtils.triangulateShape(s.p.map(q => V2(q[0], q[1])), s.h.map(h => h.map(q => V2(q[0], q[1])))), v = [...s.p, ...s.h.flat()];
    for (const [a, b, c] of f) { const A = v[a], B = v[b], C = v[c], neg = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0, [q, r] = neg ? [C, B] : [B, C]; out.push([A[0], s.y0, A[1]], [q[0], s.y0, q[1]], [r[0], s.y0, r[1]], [A[0], s.y1, A[1]], [r[0], s.y1, r[1]], [q[0], s.y1, q[1]]); }
    for (const p of [s.p, ...s.h]) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], a0 = [a[0], s.y0, a[1]], a1 = [a[0], s.y1, a[1]], b0 = [b[0], s.y0, b[1]], b1 = [b[0], s.y1, b[1]]; out.push(a0, a1, b1, a0, b1, b0); }
  }
  function columns(s) { // розгортка стінки: стовпчики між сусідніми вершинами й краями отворів
    const n = s.o.length, len = [0]; for (let i = 0; i < n; i++) { const a = s.o[i], b = s.o[(i + 1) % n]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const br = [...len]; for (const c of s.cut) br.push(c.s0, c.s1); br.sort((a, b) => a - b); const S = br.filter((v, i) => !i || v - br[i - 1] > 1e-5);
    const pt = v => { let i = 0; while (i < n - 1 && len[i + 1] <= v + 1e-9) i++; const k = Math.min(1, (v - len[i]) / (len[i + 1] - len[i])), j = (i + 1) % n, m = (a, b) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; if (v >= len[n] - 1e-6) return [s.o[0], s.i[0]]; if (k < 1e-9) return [s.o[i], s.i[i]]; return [m(s.o[i], s.o[j]), m(s.i[i], s.i[j])]; };
    const P = S.map(pt), C = []; for (let i = 0; i < S.length - 1; i++) { const m = (S[i] + S[i + 1]) / 2; let y = s.y0; const pc = []; for (const c of s.cut.filter(c => c.s0 < m && c.s1 > m).sort((a, b) => a.y0 - b.y0)) { if (c.y0 > y) pc.push([y, c.y0]); y = Math.max(y, c.y1); } if (y < s.y1) pc.push([y, s.y1]); C.push(pc); }
    return { P, C };
  }
  function triWall(s, out) {
    const { P, C } = columns(s), n = C.length, at = (i, k, y) => [P[i][k][0], y, P[i][k][1]]; const Y = P.map((_, i) => { const l = C[(i + n - 1) % n], r = C[i % n]; return [...new Set([...l, ...r].flat())].sort((a, b) => a - b); }); Y[n] = Y[0];
    for (let i = 0; i < n; i++) for (const [a, b] of C[i]) {
      const l = Y[i].filter(y => y >= a && y <= b), r = Y[i + 1].filter(y => y >= a && y <= b); let p = 0, q = 0;
      while (p < l.length - 1 || q < r.length - 1) { const left = q >= r.length - 1 || (p < l.length - 1 && l[p + 1] <= r[q + 1]), T = left ? [[i, l[p]], [i, l[p + 1]], [i + 1, r[q]]] : [[i, l[p]], [i + 1, r[q + 1]], [i + 1, r[q]]]; left ? p++ : q++; out.push(...T.map(([k, y]) => at(k, 0, y)), at(T[0][0], 1, T[0][1]), at(T[2][0], 1, T[2][1]), at(T[1][0], 1, T[1][1])); }
      const oa = at(i, 0, a), ob = at(i + 1, 0, a), ia = at(i, 1, a), ib = at(i + 1, 1, a); out.push(oa, ob, ib, oa, ib, ia); const pa = at(i, 0, b), pb = at(i + 1, 0, b), qa = at(i, 1, b), qb = at(i + 1, 1, b); out.push(pa, qb, pb, pa, qa, qb);
    }
    const has = (c, y) => c.some(([a, b]) => y > a && y < b); for (let i = 0; i < n; i++) { const y = Y[i], l = C[(i + n - 1) % n], r = C[i]; for (let k = 0; k < y.length - 1; k++) { const m = (y[k] + y[k + 1]) / 2, A = has(l, m), B = has(r, m); if (A === B) continue; const o0 = at(i, 0, y[k]), o1 = at(i, 0, y[k + 1]), i0 = at(i, 1, y[k]), i1 = at(i, 1, y[k + 1]); A ? out.push(o0, o1, i1, o0, i1, i0) : out.push(o0, i1, o1, o0, i0, i1); } }
  }
  const NL = 180, cs = Array.from({ length: NL }, (_, i) => [Math.cos(i / NL * 2 * Math.PI), Math.sin(i / NL * 2 * Math.PI)]);
  function triLathe(s, out) { const p = area(s.p) > 0 ? s.p : [...s.p].reverse(), P = (q, k) => [q[0] * cs[k % NL][0], q[1], q[0] * cs[k % NL][1]]; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; for (let k = 0; k < NL; k++) out.push(P(a, k), P(b, k), P(b, k + 1), P(a, k), P(b, k + 1), P(a, k + 1)); }); }
  function mesh(solids) { const v = []; for (const s of solids) s.k === 'p' ? triPrism(s, v) : s.k === 'l' ? triLathe(s, v) : triWall(s, v); const o = []; const e = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-7; for (let i = 0; i < v.length; i += 3) if (!e(v[i], v[i + 1]) && !e(v[i + 1], v[i + 2]) && !e(v[i], v[i + 2])) o.push(v[i], v[i + 1], v[i + 2]); return o; }
  // з коробки на стіл принтера: кришку кладемо лицем донизу
  const onBed = (pl, k) => { const q = pl.prt[k]; return q.flip ? ([x, y, z]) => [x, q.y1 - y, -z] : ([x, y, z]) => [x, y - q.y0, z]; };
  function stl(pl, k) { // двійковий STL, вісь Z угору
    const m = mesh(pl.prt[k].s), f = onBed(pl, k), n = m.length / 3, b = new ArrayBuffer(84 + n * 50), d = new DataView(b); [...'Voltyk case, mm'].forEach((c, i) => d.setUint8(i, c.charCodeAt(0))); d.setUint32(80, n, true); let p = 84;
    for (let i = 0; i < m.length; i += 3) { const v = [0, 1, 2].map(j => { const q = f(m[i + j]); return [q[0], -q[2], q[1]]; }), a = v[0], u = v[1].map((x, j) => x - a[j]), w = v[2].map((x, j) => x - a[j]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N) || 1; for (const x of N) { d.setFloat32(p, x / l, true); p += 4; } for (const q of v) for (const x of q) { d.setFloat32(p, x, true); p += 4; } p += 2; }
    return b;
  }

  /* ---------- нарізка ---------- */
  function section(solids, y) { // зріз на висоті y: набір тіл, кожне зі своїми контурами
    const r = []; for (const s of solids) { if (y <= s.y0 || y >= s.y1) continue; if (s.k === 'p') { r.push([s.p, ...s.h]); continue; }
      if (s.k === 'l') { const x = []; s.p.forEach((a, i) => { const b = s.p[(i + 1) % s.p.length]; if (a[1] > y !== b[1] > y) x.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); }); x.sort((a, b) => a - b); for (let i = 0; i < x.length; i += 2) r.push([cs.map(q => [q[0] * x[i + 1], q[1] * x[i + 1]]), cs.map(q => [q[0] * x[i], q[1] * x[i]])]); continue; }
      const { P, C } = s.col || (s.col = columns(s)), n = C.length, on = C.map(c => c.some(([a, b]) => y > a && y < b)); if (on.every(Boolean)) { r.push([uniq(s.o), uniq(s.i)]); continue; } let k = on.indexOf(false); for (let j = 0; j < n;) { const a = (k + j) % n; if (!on[a]) { j++; continue; } const o = [P[a][0]], i = [P[a][1]]; while (j < n && on[(k + j) % n]) { const q = (k + j) % n; o.push(P[q + 1][0]); i.push(P[q + 1][1]); j++; } r.push([[...o, ...i.reverse()]]); } }
    return r;
  }
  const G0 = 0.5;
  function sdf(sec, bb) { // відстань до краю матеріалу на сітці: всередині від'ємна
    const nx = Math.ceil((bb[1] - bb[0]) / G0) + 1, nz = Math.ceil((bb[3] - bb[2]) / G0) + 1, D = new Float32Array(nx * nz).fill(9), E = new Float32Array(nx * nz), I = new Uint8Array(nx * nz);
    for (const rings of sec) {
      let zi = nz, za = 0; E.fill(9); I.fill(0); for (const p of rings) for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length], x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - 2.4 - bb[0]) / G0)), x1 = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) + 2.4 - bb[0]) / G0)), z0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - 2.4 - bb[2]) / G0)), z1 = Math.min(nz - 1, Math.ceil((Math.max(a[1], b[1]) + 2.4 - bb[2]) / G0)), dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, L = Math.sqrt(l) || 1; zi = Math.min(zi, z0); za = Math.max(za, z1);
        for (let j = z0; j <= z1; j++) { const pz = bb[2] + j * G0 - a[1]; let lo = x0, hi = x1; if (Math.abs(dz) > 1e-6) { const xc = a[0] + dx * pz / dz - bb[0], hw = 2.4 * L / Math.abs(dz); lo = Math.max(lo, Math.floor((xc - hw) / G0)); hi = Math.min(hi, Math.ceil((xc + hw) / G0)); } for (let k = lo; k <= hi; k++) { const px = bb[0] + k * G0 - a[0], t = l ? Math.max(0, Math.min(1, (px * dx + pz * dz) / l)) : 0, ex = px - dx * t, ez = pz - dz * t, q = Math.sqrt(ex * ex + ez * ez), m = j * nx + k; if (q < E[m]) E[m] = q; } }
        if (a[1] !== b[1]) { const [u, v] = a[1] < b[1] ? [a, b] : [b, a]; for (let j = Math.max(0, Math.ceil((u[1] - bb[2]) / G0)); j < nz && bb[2] + j * G0 < v[1]; j++) { const z = bb[2] + j * G0; if (z < u[1]) continue; const k = Math.ceil((u[0] + (v[0] - u[0]) * (z - u[1]) / (v[1] - u[1]) - bb[0]) / G0); if (k < nx) I[j * nx + Math.max(0, k)] ^= 1; } }
      }
      for (let j = zi; j <= za; j++) { let c = 0; for (let k = 0; k < nx; k++) { const m = j * nx + k; c ^= I[m]; const v = c ? -E[m] : E[m]; if (v < D[m]) D[m] = v; } }
    }
    return { nx, nz, D };
  }
  function iso(F, bb, lev) { // лінії рівня, зшиті в ламані
    const { nx, nz, D } = F, nxt = new Map(), P = new Map(), key = (h, i, j) => (j * nx + i) * 2 + h, cut = (h, i, j) => { const k = key(h, i, j); if (!P.has(k)) { const a = D[j * nx + i] - lev, b = (h ? D[(j + 1) * nx + i] : D[j * nx + i + 1]) - lev, t = a / (a - b); P.set(k, h ? [bb[0] + i * G0, bb[2] + (j + t) * G0] : [bb[0] + (i + t) * G0, bb[2] + j * G0]); } return k; };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const m = j * nx + i, a = D[m] < lev, b = D[m + 1] < lev, c = D[m + nx + 1] < lev, d = D[m + nx] < lev, s = a + b * 2 + c * 4 + d * 8; if (!s || s === 15) continue; const T = [0, i, j], R = [1, i + 1, j], B = [0, i, j + 1], L = [1, i, j], go = (p, q) => nxt.set(cut(...p), cut(...q)); switch (s) { case 1: go(T, L); break; case 2: go(R, T); break; case 3: go(R, L); break; case 4: go(B, R); break; case 5: go(T, L); go(B, R); break; case 6: go(B, T); break; case 7: go(B, L); break; case 8: go(L, B); break; case 9: go(T, B); break; case 10: go(R, T); go(L, B); break; case 11: go(R, B); break; case 12: go(L, R); break; case 13: go(T, R); break; case 14: go(L, T); break; } }
    const out = []; for (const s of [...nxt.keys()]) { if (!nxt.has(s)) continue; const l = [P.get(s)]; let k = s; while (nxt.has(k)) { const q = nxt.get(k); nxt.delete(k); l.push(P.get(q)); k = q; } if (l.length > 3) out.push(slim(l)); } return out;
  }
  function slim(l) { // прибираємо зайві точки на прямих
    const k = new Uint8Array(l.length); k[0] = k[l.length - 1] = 1; const st = [[0, l.length - 1]]; if (Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 1e-6 && l.length > 4) { const m = l.length >> 1; k[m] = 1; st.pop(); st.push([0, m], [m, l.length - 1]); }
    while (st.length) { const [a, b] = st.pop(); let m = 0, q = -1; for (let i = a + 1; i < b; i++) { const d = segD(l[i][0], l[i][1], l[a], l[b]); if (d > m) { m = d; q = i; } } if (m > 0.03) { k[q] = 1; st.push([a, q], [q, b]); } } return l.filter((_, i) => k[i]);
  }
  const KIND = [['Обвідка', '#8d98a8', 45], ['Зовнішня стінка', '#e8702a', 35], ['Внутрішня стінка', '#f3c93a', 50], ['Суцільний шар', '#35a68f', 50], ['Заповнення', '#c65a93', 70], ['Переїзд', '#5b6b86', 150]];
  const long = l => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
  function slicer(pl, o = pl.o) {
    const plate = o.plate === 'both' ? pl.both ? 'both' : 'base' : pl.prt[o.plate] ? o.plate : 'base', off = (Math.min(pl.w, pl.d) + 0) && (pl.both === 'x' ? [pl.w / 2 + 4, 0] : [0, pl.d / 2 + 4]), items = plate === 'both' ? [['base', -off[0], -off[1]], ['lid', off[0], off[1]]] : [[plate, 0, 0]], lh = o.lh, P0 = pl.prt[items[0][0]], NW = P0.walls || 2, fillV = P0.fill || o.fill, matV = P0.mat || o.mat, top = k => { const q = pl.prt[k]; return q.flip ? Math.max(...q.s.map(s => q.y1 - s.y0)) : Math.max(...q.s.map(s => s.y1)) - q.y0; }, H = Math.max(...items.map(i => top(i[0]))), n = Math.max(1, Math.ceil(H / lh - 0.501)), wX = Math.abs(off[0]) * (items.length - 1) + P0.w / 2, wZ = Math.abs(off[1]) * (items.length - 1) + P0.d / 2, bb = [-wX - 5, wX + 5, -wZ - 5, wZ + 5];
    const sec = i => { const y = (i + 0.5) * lh, r = []; for (const [k, dx, dz] of items) { const L = pl.prt[k], sg = L.flip ? -1 : 1; for (const q of section(L.s, L.flip ? L.y1 - y : L.y0 + y)) r.push(q.map(p => p.map(v => [v[0] + dx, v[1] * sg + dz]))); } return r; };
    const sk = [], keyS = i => sk[i] ??= (() => { const q = sec(i); let h = 7; for (const r of q) for (const p of r) for (let j = 0; j < p.length; j += 3) h = (h * 31 + Math.round(p[j][0] * 50) * 7 + Math.round(p[j][1] * 50)) | 0; return q.length + '.' + h; })();
    const fc = new Map(), field = i => { const k = keyS(i); let f = fc.get(k); if (!f) { f = sdf(sec(i), bb); fc.set(k, f); if (fc.size > 14) fc.delete(fc.keys().next().value); } return f; };
    const sh = Math.max(2, Math.round(0.8 / lh)), lc = new Map(), stat = new Map(), idx = i => { const a = j => j < 0 || j >= n ? '-' : keyS(j); return [keyS(i), a(i - sh), a(i + sh), a(i - 1), a(i + 1), i & 1, i ? 1 : 0].join('|'); };
    function layer(i) {
      const k = idx(i); let r = lc.get(k); if (r) return r; const F = field(i), { nx, nz, D } = F, P = [], add = (kind, l) => { if (l.length > 1) P.push({ k: kind, l }); };
      if (!i) for (const q of iso(F, bb, 2.2)) add(0, q); for (let w = NW - 1; w > 0; w--) for (const q of iso(F, bb, -(w + 0.5) * W)) if (long(q) > 4) add(2, q); for (const q of iso(F, bb, -0.5 * W)) add(1, q);
      const nb = [i - sh, i - 1, i + 1, i + sh].map(j => j < 0 || j >= n ? null : field(j).D), at = (A, x, z) => { const u = (x - bb[0]) / G0, v = (z - bb[2]) / G0, a = Math.floor(u), b = Math.floor(v); if (a < 0 || b < 0 || a >= nx - 1 || b >= nz - 1) return 9; const p = u - a, q = v - b, m = b * nx + a; return (A[m] * (1 - p) + A[m + 1] * p) * (1 - q) + (A[m + nx] * (1 - p) + A[m + nx + 1] * p) * q; };
      const kindAt = (x, z) => at(D, x, z) > -NW * W + 0.02 ? 0 : nb.some(A => !A || at(A, x, z) > -0.3) ? 3 : 4, c = Math.SQRT1_2, dx = c, dz = i & 1 ? -c : c, R = Math.hypot(bb[1], bb[3]), ev = Math.max(fillV >= 100 ? 1 : 2, Math.round(100 / fillV)); let flip = 0;
      for (let q = -Math.floor(R / W); q <= R / W; q++) { const px = -dz * q * W, pz = dx * q * W; const line = []; let cur = 0, s = 0; const every = q % ev === 0; for (let t = -R; t <= R; t += 0.5) { let g = kindAt(px + dx * t, pz + dz * t); if (g === 4 && !every) g = 0; if (g !== cur) { if (cur && t - s > 1) line.push([cur, s, t - 0.5]); cur = g; s = t; } } if (flip ^= 1) line.reverse(); for (const [g, a, b] of line) { const A = [px + dx * a, pz + dz * a], B = [px + dx * b, pz + dz * b]; add(g, flip ? [B, A] : [A, B]); } }
      r = { p: P }; lc.set(k, r); if (lc.size > 60) lc.delete(lc.keys().next().value); return r;
    }
    function stats(i) { const k = idx(i); let s = stat.get(k); if (!s) { const t = [0, 0, 0, 0, 0, 0]; let mm = 0, last = null; for (const { k: g, l } of layer(i).p) { const L = long(l); mm += L; t[g] += L / (i ? KIND[g][2] : 20) + 0.045 * (l.length > 6 ? 6 : l.length); if (last) { const m = Math.hypot(l[0][0] - last[0], l[0][1] - last[1]); if (m > 1) t[5] += m / KIND[5][2] + 0.08; } last = l[l.length - 1]; } t[5] += 0.6; s = { t, mm, sum: t.reduce((a, b) => a + b, 0) }; stat.set(k, s); } return s; }
    const HEAT = 240;
    return { n, lh, H, bb, items, plate, mat: matV, fill: fillV, walls: NW, layer, stats, heat: HEAT,
      *total() { const t = [0, 0, 0, 0, 0, 0], cum = [HEAT]; let mm = 0; for (let i = 0; i < n; i++) { const s = stats(i); s.t.forEach((v, j) => { t[j] += v; }); mm += s.mm; cum.push(cum[i] + s.sum); yield i / n; } const vol = mm * W * lh * 1.09, f = vol / (Math.PI * 0.875 * 0.875); return { t, time: cum[n], cum, grams: vol / 1000 * PLAST[matV][1], metres: f / 1000 }; } };
  }
  G.Case = { LIB, KITS, U, W, BED, SHAPES, PLAST, COLORS, KIND, SIZE, SHOW, DEF, own0, clean, plan, clusters, mesh, stl, onBed, slicer, section, simple, area, contour };
})(globalThis);
