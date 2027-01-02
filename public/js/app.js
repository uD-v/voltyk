// Сцена, інструменти, панелі.
{
  'use strict';
  const T = THREE, { DEFS, CATS, Sim, joints, settle, contacts, pinPos, rot, holeMap, busyHoles, plugged, netlist, check, make, EX, LESSONS, DEFAULT } = Bench, MD = Models;
  const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const store = { get(k, d) { try { const v = localStorage.getItem('voltyk.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('voltyk.' + k, JSON.stringify(v)); } catch { } } };

  /* ---------- стан ---------- */
  const ser = P => ({ name: P.name, parts: P.parts.map(({ id, type, x, z, r, props, code, l }) => ({ id, type, x, z, r, props: { ...props }, ...(code !== undefined ? { code } : {}), ...(l && l.length ? { l: [...l] } : {}) })), wires: P.wires.map(w => ({ id: w.id, a: [...w.a], b: [...w.b], c: w.c, ...(w.s ? { s: w.s } : {}) })), sv: 2, ...(P.burn && P.burn.length ? { burn: P.burn.map(b => [...b]) } : {}), solder: (P.solder || []).map(s => [...s]), ...(P.case ? { case: P.case } : {}) });
  function sane(o) { // перевіряємо чужий або збережений текст
    if (!o || !Array.isArray(o.parts) || !Array.isArray(o.wires)) return null; const ids = new Set(), num = v => Number.isFinite(+v) ? Math.max(-90, Math.min(110, Math.round(+v))) : 0;
    const parts = o.parts.filter(p => p && DEFS[p.type] && !ids.has(String(p.id)) && ids.add(String(p.id))).slice(0, 200).map(p => { if (p.type === 'cap' && p.props && p.props.c <= 0.1) p = { ...p, type: 'ccap' }; /* колись кераміка була різновидом електроліту */ const d = DEFS[p.type], props = { ...(d.def || {}) }; for (const q of d.props || []) { const v = p.props && p.props[q.k]; if (v === undefined) continue; if (q.type === 'select') { if (String(v) in q.opts) props[q.k] = v; } else if (Number.isFinite(+v)) props[q.k] = Math.max(q.min, Math.min(q.max, +v)); } return { id: String(p.id), type: p.type, x: num(p.x), z: num(p.z), r: num(p.r) & 3, props, ...(d.mcu ? { code: String(p.code ?? DEFAULT) } : {}), ...(Array.isArray(p.l) ? { l: [...new Set(p.l)].filter(i => d.pins[i]) } : {}) }; });
    const by = new Map(parts.map(p => [p.id, p])), okE = e => Array.isArray(e) && by.has(String(e[0])) && DEFS[by.get(String(e[0])).type].pins[e[1]];
    return settle({ name: String(o.name || 'Без назви').slice(0, 80), parts, ...(o.sv === 2 ? { sv: 2 } : {}), burn: (Array.isArray(o.burn) ? o.burn : []).filter(okE).slice(0, 300).map(b => [String(b[0]), +b[1]]), wires: o.wires.filter(w => w && okE(w.a) && okE(w.b)).slice(0, 400).map((w, i) => ({ id: 'w' + i, a: [String(w.a[0]), +w.a[1]], b: [String(w.b[0]), +w.b[1]], c: /^#[0-9a-f]{6}$/i.test(w.c) ? w.c : '#2f6fd6', s: w.s & 3 })), solder: (Array.isArray(o.solder) ? o.solder : []).filter(s => Array.isArray(s) && by.has(String(s[0])) && (d => d.solder ? s[1] >= 0 && s[1] < 432 && s[2] >= -1 && s[2] < 432 : !d.board && d.pins[s[1]] && s[2] === -1)(DEFS[by.get(String(s[0])).type])).slice(0, 2000).map(s => [String(s[0]), s[1] | 0, s[2] | 0]), ...(o.case ? { case: Case.clean(o.case) } : {}) });
  }
  let P, sim, undo = [], redo = [], saved = '', tool = 'hand', sel = null, wireA = null, night = 0, sound = true, dirty = true, lesson = null, uid = 1, brdId = null;
  const newId = () => { let i; do i = 'n' + uid++; while (P.parts.some(p => p.id === i) || P.wires.some(w => w.id === i)); return i; };
  const part = id => P.parts.find(p => p.id === id);

  /* ---------- сцена ---------- */
  const cv = $('#view'), rn = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); rn.outputEncoding = T.sRGBEncoding; rn.toneMapping = T.ACESFilmicToneMapping; rn.shadowMap.enabled = true; rn.shadowMap.type = T.PCFSoftShadowMap;
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 5, 900), R = MD.room(sc);
  const hemi = new T.HemisphereLight('#ffffff', '#b99b74', 0.75), sun = new T.DirectionalLight('#fff4e2', 1.15), lamp = new T.SpotLight('#ffd9a0', 0, 260, 0.95, 0.6, 1);
  sun.position.set(-50, 110, 60); sun.target.position.set(12, 0, 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 85, bottom: -85, near: 20, far: 280 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  lamp.position.copy(R.lampPos); lamp.target.position.set(10, 0, 4); sc.add(hemi, sun, sun.target, lamp, lamp.target);
  const parts3 = new T.Group(), wires3 = new T.Group(), usb3 = new T.Group(), sol3 = new T.Group(), over = new T.Group(); sc.add(parts3, wires3, usb3, sol3, over);
  const envT = MD.env(rn);
  // світло: 0 день, 1 вечір із лампою, 2 темрява, де світять лише самі деталі
  const lit = Array.from({ length: 6 }, () => { const l = new T.PointLight('#fff', 0, 46, 2); l.visible = false; sc.add(l); return l; });
  function light() {
    const dark = night === 2; sc.environment = night ? null : envT; hemi.intensity = [0.18, 0.22, 0.045][night]; sun.intensity = [1.25, 0.14, 0.02][night]; lamp.intensity = night === 1 ? 2.6 : 0; rn.toneMappingExposure = night ? 1 : 0.72;
    sc.background = new T.Color(['#e9e4d8', '#0b1220', '#030509'][night]); R.bulbM.color.set(['#cfc8b4', '#fff3d0', '#1a1814'][night]); R.keyM.emissiveIntensity = [0.1, 1.1, 0.35][night]; R.scrM.color.set(dark ? '#5c6068' : '#ffffff'); MD.setNight(!!night); lit.forEach(l => { l.visible = !!night; l.intensity = 0; }); dirty = true;
  }
  const LIGHTS = ['День', 'Вечір із лампою', 'Темрява: світять лише деталі'];
  function setLight(n, say) { night = n; light(); store.set('night', n); if (say) { document.querySelectorAll('.toast.lt').forEach(t => t.remove()); toast(LIGHTS[n]); $('#toasts').lastChild.classList.add('lt'); } }
  // увечері світлодіоди освітлюють стіл довкола себе
  const LC = { red: [1, 0.1, 0.05], yellow: [1, 0.7, 0.05], green: [0.1, 1, 0.25], blue: [0.15, 0.35, 1], white: [0.9, 0.95, 1] };
  function shine() {
    if (!night) return; const src = [], put = (p, x, y, z, c, k) => { if (k > 0.02) src.push([p, x, y, z, c, k]); };
    if (sim.running) for (const p of P.parts) {
      const s = p.s, d = DEFS[p.type]; if (!s) continue;
      if (p.type === 'led' && !s.burnt) put(p, 0.5, 6, 0, LC[p.props.c], Math.min(1, s.lum || 0) * 0.9); else if (p.type === 'rgb' && s.rgb) put(p, 0.5, 6, 0, s.rgb, Math.max(...s.rgb) * 0.9);
      else if (d.mc && d.mc.rgb && s.pw && s.rgb) put(p, -9.8, 5, -0.5, s.rgb.map(v => v / 255), Math.sqrt(Math.max(...s.rgb) / 255) * 0.7);
      else if (d.neo && s.on && s.px) { const g = d.ring ? 4 : 2, m = d.neo / g; for (let q = 0; q < g; q++) { const c = [0, 0, 0]; for (let i = q * m; i < (q + 1) * m; i++) if (s.px[i]) for (let k = 0; k < 3; k++) c[k] += s.px[i][k] / 255 / m; const a = d.ring ? (d.ring[1] + (q * m + (m - 1) / 2) * 360 / d.neo) * Math.PI / 180 : 0, t = Math.max(...c); put(p, d.ring ? Math.cos(a) * d.ring[0] : -4.2 + q * 8.4, 6, d.ring ? Math.sin(a) * d.ring[0] : 0, c, Math.sqrt(t) * 1.15); } }
    }
    src.sort((a, b) => b[5] - a[5]); lit.forEach((l, i) => { const q = src[i]; if (!q) { l.intensity = 0; return; } const v = V3.get(q[0].id); l.position.set(q[1], q[2], q[3]); if (v) { v.g.updateWorldMatrix(true, false); v.g.localToWorld(l.position); } const t = Math.max(...q[4]) || 1; l.color.setRGB(...q[4].map(x => x / t)); l.intensity = q[5] * (night === 2 ? 2.4 : 1.2); });
  }
  const view = { x: 4, y: 0, z: -2, d: 118, a: 0, e: 0.98 }; let goal = null, lim = null, dMax = 300, off = [0, 0], ws = null;
  function camUpd() { const w = Math.min(1.25, Math.max(0.35, cam.aspect)), k = view.d; cam.position.set(view.x + Math.sin(view.a) * Math.cos(view.e) * k, view.y + Math.sin(view.e) * k, view.z + Math.cos(view.a) * Math.cos(view.e) * k); cam.lookAt(view.x, view.y, view.z); cam.updateMatrixWorld(); dirty = true; }
  function resize() { const w = innerWidth, h = innerHeight; rn.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); rn.setSize(w, h, false); cam.aspect = w / h; if (off[0] || off[1]) cam.setViewOffset(w, h, off[0], off[1], w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); camUpd(); }
  addEventListener('resize', () => { resize(); if (ws && ws.on) ws.aim(); });
  function fly(v) { if (matchMedia('(prefers-reduced-motion:reduce)').matches) { Object.assign(view, v); camUpd(); } else goal = v; }
  function fit(e = 0.66, back = -40) {
    if (ws && ws.on) { ws.aim(); if (e > 1.5 && goal) goal.e = 1.555; return; }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P.parts) { const b = foot(p); x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[1]); z0 = Math.min(z0, b[2]); z1 = Math.max(z1, b[3]); } if (x0 > x1) { x0 = -25; x1 = 35; z0 = -20; z1 = 20; }
    if (e < 1) z0 = Math.min(z0, back); // у кадрі лишаються ноутбук і USB-кабель
    if (back < -50 && !Phone.small()) x1 = Math.max(x1, 66); // перший погляд: видно й паяльну станцію
    const small = Phone.small(), t = Math.tan(cam.fov * Math.PI / 360), L = small ? 0 : 100, k = small ? 1 : innerWidth / (innerWidth - L), w = (x1 - x0 + 8) * k, h = (z1 - z0) * Math.max(0.75, Math.sin(e)) + (small ? 26 : 16);
    fly({ x: (x0 + x1) / 2 - (small ? 0 : w * 0.03), z: (z0 + z1) / 2 - 1.5, y: 0, d: Math.max(52, Math.min(280, Math.max(w / 2 / t / cam.aspect, h / 2 / t) * 1.06 + 6)), a: 0, e });
  }

  /* ---------- моделі на столі ---------- */
  const V3 = new Map(), W3 = new Map(); let HM = new Map();
  const elev = p => DEFS[p.type].plug ? (plugged(p, HM) ? 3.3 : 1.6) : 0;
  const keyOf = MD.key;
  const footC = new Map();
  function foot(p) { // габарит деталі на столі
    if (!footC.has(p.type)) { const m = MD.build({ type: p.type, props: { ...(DEFS[p.type].def || {}) }, s: {} }); const b = new T.Box3(); m.g.updateMatrixWorld(true); m.g.traverse(o => { if (o.isMesh) b.expandByObject(o); }); footC.set(p.type, [b.min.x, b.max.x, b.min.z, b.max.z]); }
    const [a, b, c, d] = footC.get(p.type), q = [rot(a, c, p.r), rot(b, d, p.r)]; return [p.x + Math.min(q[0][0], q[1][0]), p.x + Math.max(q[0][0], q[1][0]), p.z + Math.min(q[0][1], q[1][1]), p.z + Math.max(q[0][1], q[1][1])];
  }
  // виводи з дробовими координатами (клеми) в отвори не стають, до них ідуть лише дроти
  const air = q => q.x % 1 !== 0;
  function pinW(p, i) { if (ws && ws.on) return ws.pin(p, i); const [x, z] = pinPos(p, i), d = DEFS[p.type]; return new T.Vector3(x, d.plug ? elev(p) + (d.pins[i].y || d.top || 0.1) : d.pinY, z); }
  const place = p => { const v = V3.get(p.id); if (v) { if (ws && ws.on) return ws.place(p, v.g); v.g.visible = true; for (const o of v.g.userData.hdr || []) o.visible = true; v.g.position.set(p.x, elev(p), p.z); v.g.rotation.set(0, -p.r * Math.PI / 2, 0); } };
  function dispose(g) { g.traverse(o => { if (o.isMesh && o.userData.own) o.geometry.dispose(); }); }
  // у деталі на столі ніжки під корпусом: дріт виходить убік, а не крізь неї
  function sideways(id, i) {
    const p = part(id), d = DEFS[p.type]; if (ws && ws.on || !d.plug || d.top || /^(res|diode)$/.test(p.type) || air(d.pins[i]) || plugged(p, HM)) return null;
    const a = d.pins.map((q, k) => air(q) ? null : pinPos(p, k)).filter(Boolean), [x, z] = pinPos(p, i), f = foot(p), xs = a.map(q => q[0]), zs = a.map(q => q[1]), sx = Math.max(...xs) - Math.min(...xs), sz = Math.max(...zs) - Math.min(...zs), alongX = sx < sz, v = alongX ? x : z, l = alongX ? xs : zs, m = (Math.min(...l) + Math.max(...l)) / 2, [lo, hi] = alongX ? [f[0], f[1]] : [f[2], f[3]];
    const s = v > m + 0.1 ? 1 : v < m - 0.1 ? -1 : hi - v <= v - lo + 0.3 ? 1 : -1; return { v: new T.Vector3(alongX ? s : 0, 0, alongX ? 0 : s), n: Math.max(2.6, (s > 0 ? hi - v : v - lo) + 0.7), x: alongX };
  }
  function wireMesh(w) {
    const a = pinW(part(w.a[0]), w.a[1]), b = pinW(part(w.b[0]), w.b[1]), g = new T.Group(), L = a.distanceTo(b), up = new T.Vector3(0, 1, 0), h = Math.min(13, 2.6 + L * 0.17), k = [...w.id].reduce((s, c) => s + c.charCodeAt(0), 0) % 7 * 0.35;
    const S = [w.a, w.b].map(e => sideways(e[0], e[1])), plugs = [w.a, w.b].map(e => !DEFS[part(e[0]).type].pads && !JT.has(e[0] + '.' + e[1])), end = (e, i) => S[i] ? [e.clone().addScaledVector(S[i].v, plugs[i] ? 2 : 0), e.clone().addScaledVector(S[i].v, S[i].n), e.clone().addScaledVector(S[i].v, S[i].n + 1.3).addScaledVector(up, 1.5)] : plugs[i] ? [e.clone().addScaledVector(up, 1.9), e.clone().addScaledVector(up, 2.9)] : [e, e.clone().addScaledVector(up, 2.6)]; // дріт починається всередині роз'єму
    const A = end(a, 0), Z = end(b, 1), u = A[A.length - 1], q = Z[Z.length - 1], p = [...A, u.clone().lerp(q, 0.2).setY(Math.max(a.y, b.y) + h * 0.85 + k), u.clone().lerp(q, 0.8).setY(Math.max(a.y, b.y) + h * 0.85 + k), ...Z.reverse()]; if (ws && ws.on) p.splice(0, p.length, ...ws.path(w));
    const m = MD.M(w.c, 0.45), t = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(p, false, 'centripetal'), Math.max(40, Math.min(80, Math.round(L * 1.6))), 0.3, 8), m); t.castShadow = true; t.receiveShadow = true; t.userData.own = true; g.add(t);
    for (const [e, id] of [[a, w.a[0]], [b, w.b[0]]]) { const pin = (e === a ? w.a : w.b)[1]; if (JT.has(id + '.' + pin) && !(w.s & (e === a ? 1 : 2))) { const o = MD.cyl(g, 0.14, 1.5, MD.M('#c87a3c', 0.35, 0.8), e.x + 0.45, e.y + 0.35, e.z + 0.3); o.rotation.z = 0.5; continue; } // голий кінець лише торкається припою
      if (DEFS[part(id).type].pads || JT.has(id + '.' + (e === a ? w.a : w.b)[1])) { if (!DEFS[part(id).type].pads) continue; const o = new T.Mesh(dropG, TIN); o.position.copy(e); o.position.y -= 0.1; { const k = DEFS[part(id).type].neo > 16 ? 0.92 : 1.3; o.scale.set(k, 1.7, k); } g.add(o); continue; } const o = S[e === a ? 0 : 1], c = o ? MD.box(g, o.x ? 2.4 : 0.82, 0.82, o.x ? 0.82 : 2.4, MD.M('#1b1c1f', 0.55), e.x + o.v.x * 1.2, e.y - 0.41, e.z + o.v.z * 1.2) : MD.box(g, 0.82, 2.4, 0.82, MD.M('#1b1c1f', 0.55), e.x, e.y + 0.02, e.z); c.castShadow = true; } g.traverse(o => o.userData.wid = w.id); return g;
  }
  function sync(full) {
    HM = holeMap(P.parts); if (ws && ws.on) ws.rebuild(); const ids = new Set(P.parts.map(p => p.id));
    for (const [id, v] of V3) if (!ids.has(id)) { parts3.remove(v.g); V3.delete(id); }
    for (const p of P.parts) { let v = V3.get(p.id); const k = keyOf(p); if (!v || v.k !== k || v.p !== p) { if (v) parts3.remove(v.g); v = MD.build(p); v.k = k; v.p = p; v.g.traverse(o => o.userData.pid = p.id); parts3.add(v.g); V3.set(p.id, v); } place(p); }
    wires(full); cables(); blobs(); marks(); dirty = true;
  }
  // припій: крапля на п'ятачку й перемички між сусідніми
  const TIN = new T.MeshStandardMaterial({ color: '#dfe3ea', roughness: 0.18, metalness: 0.95 }), dropG = new T.SphereGeometry(0.46, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), barG = new T.CylinderGeometry(0.3, 0.3, 1, 12).rotateZ(Math.PI / 2);
  function blobs() {
    sol3.clear(); const at = (id, i) => { const p = part(id); if (!DEFS[p.type].solder) return pinW(p, i); if (ws && ws.on) return ws.world(p, DEFS[p.type].pins[i].x, 3.33, DEFS[p.type].pins[i].z); const [x, z] = pinPos(p, i); return new T.Vector3(x, 3.33, z); };
    for (const k of joints(P)) { const c = k.lastIndexOf('.'), o = new T.Mesh(dropG, TIN); o.position.copy(at(k.slice(0, c), +k.slice(c + 1))); o.scale.y = 1.25; o.castShadow = true; sol3.add(o); }
    for (const [id, i, j] of P.solder || []) if (j >= 0) { const a = at(id, i), b = at(id, j), o = new T.Mesh(barG, TIN); o.position.copy(a).lerp(b, 0.5); o.scale.set(a.distanceTo(b), 0.8, 1); o.rotation.y = Math.atan2(a.z - b.z, b.x - a.x); sol3.add(o); }
    for (const [id, i] of P.burn || []) if (part(id)) { const o = new T.Mesh(BURN[0], BURN[1]); o.position.copy(at(id, i)); o.position.y += 0.06; sol3.add(o); } dirty = true;
  }
  const BURN = [new T.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#140d08', roughness: 1 })];
  const fixed = p => !!(p.l && p.l.length);
  function tidy() { const js = joints(P); for (const p of P.parts) if (p.l) { p.l = p.l.filter(i => { const h = HM.get(pinPos(p, i).join()); return h && js.has(h.p.id + '.' + h.i); }); if (!p.l.length) delete p.l; } if (P.burn) P.burn = P.burn.filter(b => part(b[0])); }
  const smoke = []; function puff(v) { for (let i = 0; i < 4; i++) { const o = MD.glow(over.parent, v.x, v.y + 0.5, v.z, 1.5); o.material.color.set('#9aa3b0'); o.onBeforeRender = () => { }; o.material.blending = T.NormalBlending; smoke.push({ o, t: -i * 0.12, x: v.x, y: v.y, k: Math.random() * 6 }); } }
  function smokeStep(dt) { for (let i = smoke.length - 1; i >= 0; i--) { const s = smoke[i]; s.t += dt; const k = s.t / 1.3; if (k >= 1) { s.o.parent.remove(s.o); s.o.material.dispose(); smoke.splice(i, 1); } else if (k > 0) { s.o.position.set(s.x + Math.sin(s.k + s.t * 3) * k * 1.6, s.y + 0.6 + k * 11, s.o.position.z); s.o.scale.setScalar(1.4 + k * 5); s.o.material.opacity = 0.38 * (1 - k); } dirty = true; } }
  const NOPE = 'Макетка працює без паяння. Паяйте до виводів деталей або візьміть «Плату під пайку»', pcbP = id => DEFS[part(id).type].solder; let sucked = false;
  function soldPoint(n, prev) { // паяльник: крапля, а при веденні ще й доріжка від попереднього отвору
    P.solder = P.solder || []; const id = n[0], js = joints(P); let done = false;
    if (prev && prev[0] === id) { let [r0, c0, r1, c1] = [Math.floor(prev[1] / 24), prev[1] % 24, Math.floor(n[1] / 24), n[1] % 24]; while (r0 !== r1 || c0 !== c1) { const a = r0 * 24 + c0; r0 += Math.sign(r1 - r0); c0 += Math.sign(c1 - c0); const b = r0 * 24 + c0; if (!P.solder.some(s => s[0] === id && (s[1] === a && s[2] === b || s[1] === b && s[2] === a))) { P.solder.push([id, a, b]); done = true; } } }
    else if (!js.has(id + '.' + n[1])) { P.solder.push([id, n[1], -1]); done = true; }
    grip(n); if (done || !prev) { blobs(); puff(pinW(part(id), n[1])); hiss(0.18, 5200, 0.05); }
  }
  function ironWire(a, b) { // дріт, припаяний прямо до виводів двох деталей
    const w = P.wires.find(w => [[w.a, w.b], [w.b, w.a]].some(([x, y]) => x + '' === a + '' && y + '' === b + '')); if (w) w.s = 3; else if (roomy(a) && roomy(b)) addWire(a, b, 3);
  }
  // розплавлений припій бере всі дроти й ніжки, що торкаються цього місця
  const same = (e, n) => e[0] === n[0] && e[1] === n[1], MAXW = 4;
  function grip(n) { for (const w of P.wires) { if (same(w.a, n)) w.s |= 1; if (same(w.b, n)) w.s |= 2; } if (pcbP(n[0])) for (const p of P.parts) if (DEFS[p.type].plug) DEFS[p.type].pins.forEach((_, i) => { const h = HM.get(pinPos(p, i).join()); if (h && h.p.id === n[0] && h.i === n[1] && !(p.l ||= []).includes(i)) p.l.push(i); }); }
  // у отвір макетки влазить один вивід: ніжка чи кінець дроту
  const OCCUPIED = 'В отворі вже стоїть ніжка чи дріт, а тримає він лише один вивід. Візьміть інший отвір у цьому ж стовпчику чи ряду шини';
  const clashes = t => { const busy = busyHoles(P, t.id); return DEFS[t.type].pins.some((q, i) => q.x % 1 === 0 && busy.has(pinPos(t, i).join())); };
  function roomy(n) { if (DEFS[part(n[0]).type].board && !pcbP(n[0])) { if (!busyHoles(P).has(pinPos(part(n[0]), n[1]).join())) return true; toast(OCCUPIED, true); return false; } if (P.wires.filter(w => same(w.a, n) || same(w.b, n)).length < MAXW) return true; toast(`На виводі «${pinText(n).replace(/, не припаяно$/, '')}» уже ${MAXW} дроти, більше не втримається. Розведіть їх на макетці або платі під пайку`, true); return false; }
  // паяльник гріє місце, доки його тримають: рано забрали, і припій не розтанув; перетримали, і п'ятачок відшарувався
  let heat = null; const SOFT = /^(led|rgb|npn|mos|lm35|dht|inmp441|neo8|neo16|neo24|oled|ne555|hc595|ntc|ldr|diode)$/;
  function warm(n) {
    const p = part(n[0]), q = DEFS[p.type].pins[n[1]].n; if ((P.burn || []).some(b => same(b, n))) { heat = null; toast('Цей п’ятачок уже відшарувався. Замініть деталь: оберіть її рукою', true, p.id); return; }
    const need = /^(GND|−)/.test(q) ? 2.1 : 1.5; heat = { n, t: 0, need, burn: need + (SOFT.test(p.type) ? 1.9 : 2.8), ok: false, at: performance.now(), st: '' }; hud();
  }
  function melt() { // припій розтанув
    const n = heat.n, a = orb && orb.from && orb.from[0] !== n[0] ? orb.from : wireA; heat.ok = true; Phone.buzz(20); soldPoint(n); wireA = tmpWire = null; if (orb) orb.from = n;
    if (a && part(a[0]) && a[0] !== n[0]) { ironWire(a, n); if (orb) orb.from = null; } else if (!pcbP(n[0]) && !P.wires.some(w => same(w.a, n) || same(w.b, n))) wireA = n;
    sim.build(); wires(w => same(w.a, n) || same(w.b, n)); blobs();
  }
  function scorch() { // перегрів
    const n = heat.n, p = part(n[0]); heat = null; Phone.buzz([60, 40, 120]); (P.burn ||= []).push([...n]); P.solder = (P.solder || []).filter(s => s[0] !== n[0] || (s[1] !== n[1] && s[2] !== n[1])); wireA = tmpWire = null; if (orb) orb.sol = orb.from = null; for (let i = 0; i < 3; i++) puff(pinW(p, n[1])); hiss(0.5, 1500, 0.2); changed(); hud();
    toast(`Перегріто: ${pcbP(n[0]) ? 'п’ятачок ' + DEFS[p.type].pins[n[1]].n + ' відшарувався від плати' : 'вивід ' + DEFS[p.type].pins[n[1]].n + ' більше не має контакту'}. Скасуйте або замініть деталь`, true, p.id);
  }
  function heatTick(now) {
    if (!heat) return; const dt = Math.min(1, (now - heat.at) / 1000); heat.at = now;
    if (heat.to && !same(heat.to, heat.n)) { heat.mv = (heat.mv || 0) + dt; while (heat.mv > 0.16 && !same(heat.to, heat.n)) { heat.mv -= 0.16; const [r, c] = [Math.floor(heat.n[1] / 24), heat.n[1] % 24], R1 = Math.floor(heat.to[1] / 24), C1 = heat.to[1] % 24, m = [heat.n[0], (r + Math.sign(R1 - r)) * 24 + c + Math.sign(C1 - c)]; if ((P.burn || []).some(b => same(b, m))) { heat.to = heat.n; break; } soldPoint(m, heat.n); heat.n = m; heat.t = heat.need; sim.build(); blobs(); } }
    else heat.t += dt;
    if (!heat.ok && heat.t >= heat.need) melt(); if (heat.t >= heat.burn) { scorch(); return; }
    const st = !heat.ok ? 'a' : heat.t > heat.need + (heat.burn - heat.need) * 0.45 ? 'c' : 'b'; if (st !== heat.st) { heat.st = st; hud(); } if (Math.random() < dt * (st === 'c' ? 9 : st === 'b' ? 3 : 0.8)) puff(pinW(part(heat.n[0]), heat.n[1])); if (Math.random() < dt * 5) hiss(0.06, st === 'c' ? 2600 : 5200, 0.025); marks();
  }
  function suck(n) { // відсос: знімає краплю й доріжки, що до неї підходять; сусідні краплі лишаються
    const [id, i] = n; if (!joints(P).has(id + '.' + i)) return; const rest = new Set(); P.solder = P.solder.filter(s => { if (s[0] !== id || (s[1] !== i && s[2] !== i)) return true; if (s[2] >= 0) rest.add(s[1] === i ? s[2] : s[1]); return false; });
    const js = joints(P); rest.forEach(k => { if (!js.has(id + '.' + k)) P.solder.push([id, k, -1]); }); sucked = true; wireA = tmpWire = null; if (pcbP(id)) for (const w of P.wires) { if (same(w.a, n)) w.s &= 2; if (same(w.b, n)) w.s &= 1; }  if (!pcbP(id)) { const c = P.wires.length; P.wires = P.wires.filter(w => !(same(w.a, n) && w.s & 1 || same(w.b, n) && w.s & 2)); if (P.wires.length < c) toast('Дріт відпаяно'); } blobs(); hiss(0.09, 900, 0.16); const r = R.tools.pump.userData.rod; r.position.y = 13; setTimeout(() => { r.position.y = 17.4; dirty = true; }, 170);
  }
  function cables() { usb3.children.slice().forEach(g => { usb3.remove(g); dispose(g); }); P.parts.filter(p => DEFS[p.type].mcu).forEach((p, i) => usb3.add(ws && ws.on ? ws.cable(p) : MD.cable(p, i, elev(p)))); dirty = true; }
  let JT = new Set(); function wires(filter) { JT = joints(P); const ok = new Set(P.wires.map(w => w.id)); for (const [id, g] of W3) if (!ok.has(id)) { wires3.remove(g); dispose(g); W3.delete(id); } for (const w of P.wires) { if (typeof filter === 'function' && !filter(w)) continue; const o = W3.get(w.id); if (o) { wires3.remove(o); dispose(o); } const g = wireMesh(w); W3.set(w.id, g); wires3.add(g); } }

  /* позначки поверх: вибір, кінці дроту, щупи */
  const ringG = new T.TorusGeometry(0.62, 0.11, 8, 24).rotateX(-Math.PI / 2), mk = (c, o = 1) => new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: o });
  const MK = { hover: mk('#f3c93a'), good: mk('#35d06a'), bad: mk('#ff8a7a'), sel: new T.LineBasicMaterial({ color: '#f3c93a', depthTest: false, transparent: true }) };
  const ring = (v, m) => { const o = new T.Mesh(ringG, m); o.position.copy(v); o.position.y += 0.15; o.renderOrder = 9; return o; };
  let hover = null, tmpWire = null;
  function probe(v, c, s, sock) { // щуп і кабель до тестера
    const g = new T.Group(), d = new T.Vector3(s * 0.32, 1, 0.25).normalize(), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d); const h = new T.Group(); h.position.copy(v); h.quaternion.copy(q); MD.cyl(h, 0.1, 3, MD.METAL, 0, 0, 0, 0.2, 8); MD.cyl(h, 0.75, 9, MD.M(c, 0.45), 0, 3, 0, 0.6, 16); MD.cyl(h, 1.05, 0.5, MD.M(c, 0.45), 0, 3.4, 0); g.add(h);
    const e = v.clone().addScaledVector(d, 12), S = R.met.localToWorld(new T.Vector3(sock, 7, 14.5)); const t = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([e, e.clone().addScaledVector(d, 4), e.clone().lerp(S, 0.55).setY(0.6), S.clone().add(new T.Vector3(0, 0, 8)).setY(1), S.clone().add(new T.Vector3(0, 0, 3.5)), S]), 60, 0.36, 8), MD.M(c, 0.45)); t.castShadow = true; g.add(t); return g;
  }
  function marks() {
    over.clear(); if (ws && ws.on) ws.marks(over); else if (sel && part(sel)) { const b = foot(part(sel)), y = DEFS[part(sel).type].plug ? elev(part(sel)) + 0.2 : 0.2, pt = [[b[0] - 0.6, b[2] - 0.6], [b[1] + 0.6, b[2] - 0.6], [b[1] + 0.6, b[3] + 0.6], [b[0] - 0.6, b[3] + 0.6]].map(([x, z]) => new T.Vector3(x, y, z)); for (const k of [0, 0.12, 0.24]) { const l = new T.LineLoop(new T.BufferGeometry().setFromPoints(pt.map(v => v.clone().setY(y + k))), MK.sel); l.renderOrder = 9; over.add(l); } }
    if (sel && P.wires.some(w => w.id === sel)) { const w = P.wires.find(x => x.id === sel); [w.a, w.b].forEach(e => over.add(ring(pinW(part(e[0]), e[1]), MK.hover))); }
    if (drag && drag.on && DEFS[drag.p.type].plug) { const n = netlist(P); DEFS[drag.p.type].pins.forEach((q, i) => { if (air(q)) return; const [x, z] = pinPos(drag.p, i), h = HM.has(x + ',' + z); over.add(ring(new T.Vector3(x, 3.4, z), h ? MK.good : MK.bad)); }); }
    if (wireA) over.add(ring(pinW(part(wireA[0]), wireA[1]), MK.good)); if (hover && part(hover[0])) over.add(ring(pinW(part(hover[0]), hover[1]), MK.hover));
    if (heat) { const v = pinW(part(heat.n[0]), heat.n[1]), k = Math.min(1, heat.t / heat.need), c = !heat.ok ? '#f3c93a' : heat.st === 'c' ? '#ff3b2a' : '#35d06a', o = new T.Mesh(new T.RingGeometry(1, 1.45, 36, 1, Math.PI / 2, -Math.PI * 2 * k), new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, side: T.DoubleSide })); o.rotation.x = -Math.PI / 2; o.position.copy(v); o.position.y += 0.3; o.renderOrder = 10; over.add(o); }
    if (tmpWire) over.add(tmpWire); if (sim && sim.meter) sim.meter.pts.forEach((q, i) => { if (part(q[0])) over.add(probe(pinW(part(q[0]), q[1]), i ? '#22252b' : '#d8322b', i ? -1 : 1, i ? -4 : 4)); }); dirty = true;
  }

  /* ---------- зміни ---------- */
  const snap = () => JSON.stringify(ser(P));
  function setProject(o, opt = {}) { stop(true); P = o; sel = wireA = hover = tmpWire = null; const mt = sim && sim.meter; sim = new Sim(P); sim.onSerial = serial; sim.onAudio = stream; sim.onWarn = (id, m) => toast(m, true, id); if (mt && opt.keep) { sim.meter = mt; mt.pts = mt.pts.filter(q => part(q[0])); sim.build(); } saved = snap(); store.set('last', ser(P)); footerSync(); sync(); if (ws && ws.on) ws.refresh(!opt.keep); else if (opt.fit !== false) fit(); }
  function commit() { const s = snap(); if (s === saved) return; undo.push(saved); if (undo.length > 80) undo.shift(); redo.length = 0; saved = s; store.set('last', ser(P)); hist(); lessonTick(); }
  function hist() { $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length; }
  function travel(a, b) { if (!a.length) return; b.push(saved); setProject(JSON.parse(a.pop()), { fit: false, keep: true }); hist(); props(); }
  function changed(full) { HM = holeMap(P.parts); tidy(); if (sim.meter) { sim.meter.pts = sim.meter.pts.filter(q => part(q[0])); } sim.build(); sync(full); commit(); footerSync(); }
  function del(id) { const p = part(id); if (p) { P.solder = (P.solder || []).filter(s => s[0] !== id); P.burn = (P.burn || []).filter(b => b[0] !== id); P.parts = P.parts.filter(q => q !== p); P.wires = P.wires.filter(w => w.a[0] !== id && w.b[0] !== id); } else P.wires = P.wires.filter(w => w.id !== id); sel = null; if (wireA && !part(wireA[0])) wireA = null; hover = null; changed(); props(); }
  const over2 = (a, b) => a[0] < b[1] - 0.1 && b[0] < a[1] - 0.1 && a[2] < b[3] - 0.1 && b[2] < a[3] - 0.1;
  function autoPlace(p) { // шукає вільне місце: у макетці або на столі
    const d = DEFS[p.type], busy = new Set(); HM = holeMap(P.parts);
    if (d.plug) {
      const bs = P.parts.filter(q => DEFS[q.type].board), pl = P.parts.filter(q => plugged(q, HM)); pl.forEach(q => DEFS[q.type].pins.forEach((_, i) => busy.add(pinPos(q, i).join())));
      P.wires.forEach(w => [w.a, w.b].forEach(e => { const q = part(e[0]); if (q) busy.add(pinPos(q, e[1]).join()); }));
      const F = pl.map(foot);
      for (const b of bs) for (const row of [-3, -4, -5, -2, -1, 2, 3, 4, 5, -6]) for (let x = b.x - 32; x <= b.x + 32; x++) {
        p.x = x; p.z = b.z + row; const s = new Map(); let ok = true;
        d.pins.forEach((q, i) => { if (air(q)) return; const k = pinPos(p, i).join(), h = HM.get(k); if (!h || busy.has(k)) { ok = false; return; } const st = h.p.id + (DEFS[h.p.type].pins[h.i].b || '#' + h.i); if (/[+-]$/.test(st)) { ok = false; return; } if (s.has(st) && s.get(st) !== (q.b || i)) ok = false; s.set(st, q.b || i); });
        if (ok && !F.some(f => over2(f, foot(p)))) return true;
      }
    }
    const F = P.parts.map(foot), cx = Math.round(view.x), cz = Math.round(view.z);
    for (let k = 0; k < 60; k++) for (let a = 0; a < 16; a++) { p.x = Math.round(cx + Math.cos(a / 8 * Math.PI) * k * 1.6); p.z = Math.round(cz + Math.sin(a / 8 * Math.PI) * k); const f = foot(p); if (f[0] < -48 || f[1] > 56 || f[2] < -34 || f[3] > 34) continue; if (!F.some(q => over2([q[0] - 1.5, q[1] + 1.5, q[2] - 1.5, q[3] + 1.5], f))) return true; }
    p.x = cx; p.z = cz;
  }
  function addPart(type, at) { const d = DEFS[type], p = { id: newId(), type, x: 0, z: 0, r: 0, props: { ...(d.def || {}) } }; if (d.mcu) p.code = DEFAULT; if (at) [p.x, p.z] = at; else autoPlace(p); P.parts.push(p); sel = p.id; return p; }
  function rotate(p) { if (fixed(p)) { toast('Деталь припаяна. Спершу зніміть припій відсосом'); return; } const had = plugged(p, HM); if (had && clashes({ ...p, r: (p.r + 1) & 3 })) { toast(OCCUPIED, true); return; } const c = foot(p), cx = (c[0] + c[1]) / 2, cz = (c[2] + c[3]) / 2; p.r = (p.r + 1) & 3; if (!had) { const f = foot(p); p.x += Math.round(cx - (f[0] + f[1]) / 2); p.z += Math.round(cz - (f[2] + f[3]) / 2); } changed(w => w.a[0] === p.id || w.b[0] === p.id || true); }
  const COL = ['#d8322b', '#22252b', '#f2b90f', '#1f9d55', '#2f6fd6', '#ee7a22', '#8a4fc7', '#e9ebee']; let ci = 2;
  function wireColor(a, b) { const N = netlist(P), n = [N.net(part(a[0]), a[1]), N.net(part(b[0]), b[1])]; for (const p of P.parts) { const d = DEFS[p.type]; if (!d.mcu && d.cat !== 'power') continue; d.pins.forEach((q, i) => { if (!n.includes(N.net(p, i))) return; if (/^GND|−/.test(q.n)) n.gnd = 1; if (/^(5V|3V3|\+|VIN)$/.test(q.n)) n.vcc = 1; }); } if (n.gnd) return COL[1]; if (n.vcc) return COL[0]; ci = ci >= 6 ? 2 : ci + 1; return COL[ci]; }

  /* ---------- вказівник ---------- */
  const ray = new T.Raycaster(), nd = new T.Vector2(), pl = new T.Plane(new T.Vector3(0, 1, 0), 0), hitV = new T.Vector3();
  const setRay = e => { nd.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(nd, cam); };
  const onPlane = (e, y) => { setRay(e); pl.constant = -y; return ray.ray.intersectPlane(pl, hitV) ? hitV.clone() : null; };
  function pick(e) { setRay(e); const h = ray.intersectObjects(ws && ws.on ? [parts3, wires3, usb3, ws.boxG] : [parts3, wires3, usb3], true).find(o => o.object.visible && o.object.type === 'Mesh' && !(ws && ws.on && ws.step === 1 && !o.object.userData.pid && !o.object.userData.solid)); return h && (h.object.userData.wid || h.object.userData.pid) && (h.object.userData.wid ? { w: h.object.userData.wid, d: h.distance } : { p: h.object.userData.pid, d: h.distance }); }
  function pickRoom(e) { setRay(e); const h = ray.intersectObjects(sc.children, true).find(o => o.object.isMesh); return h && h.object.userData.hot; }
  const pv = new T.Vector3();
  function pickPin(e, max = e.pointerType === 'touch' ? 26 : 15, only) {
    let best = null, bd = max; for (const p of P.parts) { const d = DEFS[p.type]; if (only && d.board && !d.solder) continue; const inn = d.plug && plugged(p, HM) && !(only && d.pins.every((_, i) => { const h = HM.get(pinPos(p, i).join()); return !h || !DEFS[h.p.type].solder; })); if (inn && !d.pins.some(air)) continue; for (let i = 0; i < d.pins.length; i++) { if (inn && !air(d.pins[i])) continue; pv.copy(pinW(p, i)).project(cam); const q = Math.hypot((pv.x + 1) / 2 * innerWidth - e.clientX, (1 - pv.y) / 2 * innerHeight - e.clientY); if (q < bd - (d.board ? 0 : -1.5)) { bd = q; best = [p.id, i]; } } } return best;
  }
  function pinText([id, i]) { const p = part(id), d = DEFS[p.type], q = d.pins[i]; if (d.board) { const m = /^([TB])([+-])/.exec(q.n), on = P.parts.find(o => plugged(o, HM) && DEFS[o.type].pins.some((_, k) => pinPos(o, k).join() === pinPos(p, i).join())); let s = m ? `шина ${m[2] === '+' ? '+' : '−'} ${m[1] === 'T' ? 'вгорі' : 'внизу'}` : `отвір ${q.n}`; if (on) { const k = DEFS[on.type].pins.findIndex((_, k) => pinPos(on, k).join() === pinPos(p, i).join()); s = `${DEFS[on.type].name}: ${DEFS[on.type].pins[k].n} (${q.n})`; } if ((P.burn || []).some(b => b[0] === id && b[1] === i)) s += ', перегріто'; else if (d.solder && !joints(P).has(id + '.' + i)) s += ', не припаяно'; return s; } return `${d.name}: ${q.n.replace(/^(GND|3V3)\d/, '$1')}`; }
  const tip = $('#tip'); function showTip(e, s) { tip.hidden = !s; if (s) { tip.textContent = s; tip.style.left = Math.max(110, Math.min(innerWidth - 110, e.clientX)) + 'px'; tip.style.top = (Phone.lensOn ? Math.max(76, e.clientY - 116) : e.clientY) + 'px'; } }
  const lens = e => { if (Phone.lens(e && (drag && drag.on || orb && (orb.sol || orb.pin)) ? e : null)) dirty = true; };
  let drag = null, orb = null, press = null, turn = null; const ptr = new Map();
  function beginDrag(p, e, on) { const y = DEFS[p.type].plug ? 3.3 : 0, h = onPlane(e, y); if (!h) return; const group = [p]; if (DEFS[p.type].board) P.parts.forEach(q => { if (q !== p && DEFS[q.type].plug && DEFS[q.type].pins.some((_, i) => { const o = HM.get(pinPos(q, i).join()); return o && o.p === p; })) group.push(q); }); drag = { p, y, ox: p.x - h.x, oz: p.z - h.z, sx: e.clientX, sy: e.clientY, on, group, ids: new Set(group.map(q => q.id)) }; }
  function moveDrag(e) { const h = onPlane(e, drag.y); if (!h) return; const x = Math.max(-46, Math.min(70, Math.round(h.x + drag.ox))), z = Math.max(-33, Math.min(33, Math.round(h.z + drag.oz))), dx = x - drag.p.x, dz = z - drag.p.z; if (!dx && !dz) return; if (DEFS[drag.p.type].plug && clashes({ ...drag.p, x, z })) { if (!drag.warned) toast(OCCUPIED, true); drag.warned = true; return; } drag.warned = false; drag.group.forEach(q => { q.x += dx; q.z += dz; }); HM = holeMap(P.parts); P.parts.forEach(place); wires(w => drag.ids.has(w.a[0]) || drag.ids.has(w.b[0])); if (P.solder && P.solder.length) blobs(); if (drag.group.some(q => DEFS[q.type].mcu)) cables(); marks(); }
  cv.addEventListener('pointerdown', e => {
    audio(); cv.focus({ preventScroll: true }); ptr.set(e.pointerId, e); cv.setPointerCapture(e.pointerId); goal = null;
    if (ptr.size === 2) { if (press) press.s.down = false; const mv = drag && drag.on; heat = null; if (ws && ws.dragging) ws.drop(); drag = press = turn = null; wireA = orb && orb.started ? null : wireA; tmpWire = null; if (mv) changed(); lens(null); showTip(e, null); hud(); const [a, b] = [...ptr.values()]; orb = { two: true, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; return; }
    orb = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey, moved: false };
    if (e.button !== 0) return;
    if (tool === 'iron' || tool === 'pump') { const n = pickPin(e, undefined, true); if (n) { orb.sol = n; if (tool === 'iron') warm(n); else suck(n); } return; }
    if (tool === 'wire' || tool === 'meter') { const n = pickPin(e); if (n) { orb.pin = n; if (tool === 'wire' && !wireA) { wireA = n; orb.started = true; marks(); } } return; }
    const h = pick(e); if (ws && ws.on && ws.grab(e, h)) return; if (!h) return; orb.hit = h; const p = h.p && part(h.p); if (!p) return; const d = DEFS[p.type];
    if (sim.running && d.press) { press = p; p.s.down = true; orb = null; return; }
    if (sim.running && d.turn) { turn = { p, y: e.clientY, x: e.clientX, v: p.props[d.turn] }; }
    if (!(ws && ws.on)) beginDrag(p, e, false);
  });
  cv.addEventListener('pointerdown', e => { if (ptr.size < 2) lens(e); });
  cv.addEventListener('pointermove', e => {
    if (ptr.has(e.pointerId)) { ptr.set(e.pointerId, e); lens(e); }
    if (orb && orb.two && ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2; view.d = clampD(view.d * orb.d / d); pan(x - orb.x, y - orb.y); orb.d = d; orb.x = x; orb.y = y; return; }
    if (ws && ws.dragging) { ws.drag(e); return; }
    if (turn) { const D = DEFS[turn.p.type].turn; if (Math.hypot(e.clientX - turn.x, e.clientY - turn.y) > 4) { turn.p.props[D] = Math.max(0, Math.min(100, Math.round(turn.v + (turn.y - e.clientY + e.clientX - turn.x) * 0.5))); turn.on = true; if (sel === turn.p.id) props(); showTip(e, turn.p.props[D] + ' %'); } return; }
    if (drag) { if (!drag.on && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > (e.pointerType === 'touch' ? 10 : 5)) { drag.on = true; sel = drag.p.id; } if (drag.on && drag.p && fixed(drag.p)) { drag = null; orb = null; toast('Деталь припаяна. Спершу зніміть припій відсосом'); marks(); props(); return; } if (drag.on) moveDrag(e); return; }
    if (tool === 'iron' || tool === 'pump') {
      const n = pickPin(e, undefined, true), v = n ? pinW(part(n[0]), n[1]) : onPlane(e, 3.6); hover = n; showTip(e, n ? pinText(n) : null); if (v) { if (n) v.y += 0.3; R.tools.hold(tool, v); } const s = tool === 'iron' && (orb && orb.from && !orb.trk ? orb.from : wireA); tmpWire = s && v && (!n || n[0] !== s[0]) && (wireA || orb.far) ? preview(s, v) : null; if (!heat) marks();
      if (orb && orb.sol) { if (tool === 'pump') { if (n && n[0] === orb.sol[0] && n[1] !== orb.sol[1]) { suck(n); orb.sol = n; } } else if (!n) { if (heat && !(heat.ok && pcbP(heat.n[0]))) { heat = null; hud(); } } else if (heat && heat.ok && pcbP(n[0]) && heat.n[0] === n[0]) { if (!same(heat.to || heat.n, n)) { heat.to = n; orb.trk = true; } } else if (!heat || !same(heat.n, n)) { if (!(orb.last && same(orb.last, n))) warm(n); } orb.last = n; if (Math.hypot(e.clientX - orb.sx, e.clientY - orb.sy) > 12) orb.far = true; return; }
    }
    if (tool === 'wire' || tool === 'meter') { const n = pickPin(e), ch = JSON.stringify(n) !== JSON.stringify(hover); hover = n; showTip(e, n ? pinText(n) : null); if (tool === 'wire' && wireA) { const h = n ? pinW(part(n[0]), n[1]) : onPlane(e, 3.3); if (h) { tmpWire = preview(wireA, h); marks(); } } else if (ch) marks(); }
    else if (!orb && e.pointerType === 'mouse' && tool === 'hand') { const n = pickPin(e, 9); showTip(e, n && !DEFS[part(n[0]).type].board ? pinText(n) : null); const h = pick(e), r = h ? 0 : pickRoom(e); cv.style.cursor = h ? (h.p && sim.running && (DEFS[part(h.p).type].press || DEFS[part(h.p).type].turn) ? 'pointer' : 'grab') : r ? 'pointer' : ''; }
    if (orb && !orb.two && ptr.size) { if (!orb.moved && Math.hypot(e.clientX - orb.sx, e.clientY - orb.sy) < 6) return; if (orb.pin && orb.started) return; orb.moved = true; const dx = e.clientX - orb.x, dy = e.clientY - orb.y; orb.x = e.clientX; orb.y = e.clientY; if (orb.pan) pan(dx, dy); else { view.a -= dx * 0.005; view.e = Math.max(0.16, Math.min(1.555, view.e + dy * 0.005)); camUpd(); } }
  });
  function preview(s, h) { const a = pinW(part(s[0]), s[1]); return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([a, a.clone().setY(a.y + 3), a.clone().lerp(h, 0.5).setY(a.y + 4 + a.distanceTo(h) * 0.15), h.clone().setY(h.y + 3), h]), 24, 0.3, 8), MK.hover); }
  const clampD = d => Math.max(26, Math.min(dMax, d));
  function pan(dx, dy) { const k = view.d * 0.00085, c = Math.cos(view.a), s = Math.sin(view.a); const q = lim || [-70, 95, -55, 45]; view.x = Math.max(q[0], Math.min(q[1], view.x - (dx * c + dy * s) * k)); view.z = Math.max(q[2], Math.min(q[3], view.z - (-dx * s + dy * c) * k)); camUpd(); }
  function addWire(a, b, s = 0) { if (a[0] === b[0] && a[1] === b[1] || !s && !(roomy(a) && roomy(b))) { marks(); return; } const js = joints(P); if (!s && [a, b].some(e => js.has(e[0] + '.' + e[1]) || pcbP(e[0]))) toast('Дріт лише торкається п’ятачка. Припаяйте його паяльником'); const w = { id: newId(), a, b, c: wireColor(a, b), s }; P.wires.push(w); Phone.buzz(12); changed(x => x === w); }
  function up(e) {
    audio(); if (ac && ac.state === 'suspended') ac.resume().catch(() => { }); ptr.delete(e.pointerId); Phone.lens(null); showTip(e, null);
    if (ws && ws.dragging) { orb = null; ws.drop(); return; }
    if (press) { press.s.down = false; press = null; return; }
    if (orb && orb.two) { if (!ptr.size) orb = null; return; }
    const o = orb; orb = null; const tn = turn; turn = null; const dr = drag; drag = null;
    if (o && o.sol) { if (tool === 'iron') { if (heat && !heat.ok && heat.t > 0.2) toast('Не прогрілося. Тримайте паяльник, доки коло стане зеленим'); heat = null; if (o.far) wireA = null; tmpWire = null; hud(); } changed(); return; }
    if (e.type === 'pointercancel') { sync(); return; }
    if (tn && tn.on) { commit(); return; }
    if (dr && dr.on) { Phone.buzz(8); changed(); props(); return; }
    if (!o || o.moved || e.button > 0) return;
    if (tool === 'iron' || tool === 'pump') { if (wireA) { wireA = tmpWire = null; marks(); hud(); } if (pickPin(e) || !P.parts.some(p => !DEFS[p.type].board || DEFS[p.type].solder)) toast(NOPE); return; }
    if (tool === 'wire') { const n = pickPin(e); if (wireA && n && !(o.started && n[0] === wireA[0] && n[1] === wireA[1])) { const a = wireA; wireA = tmpWire = null; if (n[0] !== a[0] || n[1] !== a[1]) addWire(a, n); else marks(); } else if (!n && !o.started) { wireA = tmpWire = null; const h = pick(e); if (h && h.w) { sel = h.w; props(); } marks(); } hud(); return; }
    if (tool === 'meter') { if (o.pin) { const m = sim.meter; if (m.pts.length >= 2) m.pts = []; m.pts.push(o.pin); sim.build(); marks(); hud(); lessonTick(); } return; }
    const h = o.hit; if (!h) { const r = pickRoom(e); if (r === 'laptop') return openP('code'); if (r === 'lamp') { setLight(night === 1 ? 2 : 1, true); return; } if (r === 'meter' || r === 'iron' || r === 'pump') return setTool(r); sel = null; props(); marks(); return; }
    const p = h.p && part(h.p); if (p && DEFS[p.type].toggle && sim.running) { const k = DEFS[p.type].toggle; p.props[k] = +!+p.props[k]; commit(); }
    sel = h.p || h.w; props(); marks();
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('pointerleave', () => { tip.hidden = true; });
  cv.addEventListener('wheel', e => { e.preventDefault(); goal = null; const k = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022), h = lim ? null : onPlane(e, 0), n = clampD(view.d * k); if (h && Math.abs(h.x) < 150 && Math.abs(h.z) < 120) { const f = 1 - n / view.d; view.x += (h.x - view.x) * f; view.z += (h.z - view.z) * f; } view.d = n; camUpd(); }, { passive: false });
  // рамку фокуса на сцені показуємо лише тим, хто ходить клавіатурою
  addEventListener('keydown', e => { if (e.key === 'Tab') document.body.classList.add('kb'); }, true); addEventListener('pointerdown', () => document.body.classList.remove('kb'), true);
  addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; const k = e.code, c = e.ctrlKey || e.metaKey;
    if (c && k === 'KeyZ') { e.preventDefault(); e.shiftKey ? travel(redo, undo) : travel(undo, redo); } else if (c && k === 'KeyY') { e.preventDefault(); travel(redo, undo); } else if (c || e.altKey) return;
    else if (k === 'Delete' || k === 'Backspace') { if (sel) del(sel); } else if (ws && ws.on && k === 'KeyR') return; else if (k === 'KeyR') { const p = (drag && drag.p) || part(sel); if (p) { if (drag) { p.r = (p.r + 1) & 3; HM = holeMap(P.parts); P.parts.forEach(place); wires(); cables(); marks(); } else rotate(p); } }
    else if (k === 'KeyV') setTool('hand'); else if (k === 'KeyW') setTool('wire'); else if (k === 'KeyM') setTool('meter'); else if (k === 'KeyS') setTool('iron'); else if (k === 'KeyD') setTool('pump'); else if (k === 'KeyC') openP('code'); else if (k === 'Escape') { if (wireA) { wireA = tmpWire = null; marks(); hud(); } else { sel = null; props(); marks(); setTool('hand'); } } else if (k === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
  });

  /* ---------- інструменти й панелі ---------- */
  function setTool(t) { heat = null; if (ws && ws.on && /wire|iron|pump/.test(t)) ws.close(); tool = t; wireA = hover = tmpWire = null; if (t === 'meter') { if (!sim.meter) { sim.meter = { mode: 'V', pts: [], val: null }; sim.build(); } } else if (sim.meter) { sim.meter = null; sim.build(); } R.tools.hold(null); cv.style.cursor = t === 'hand' ? '' : 'crosshair'; if (t !== 'hand') { sel = null; props(); } btns(); hud(); marks(); }
  const panels = { parts: '#p-parts', code: '#p-code', less: '#p-less', chk: '#p-chk' }; let openName = null; const caseB = $('[data-t=case]');
  function openP(n, keep) { if (ws && ws.on && /parts|less/.test(n)) ws.close(); const same = openName === n && !keep; for (const k in panels) $(panels[k]).hidden = same || k !== n; openName = same ? null : n; if (openName === 'parts') partList(); if (openName === 'code') codeOpen(); if (openName === 'chk') checkOpen(); if (openName === 'less') lessons(); btns(); props(); lessonTick(); }
  function btns() { document.querySelectorAll('#tools button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.t === tool); b.setAttribute('aria-expanded', b.dataset.t === openName); }); $('#b-case').setAttribute('aria-pressed', !!ws && ws.on); $('#b-les').setAttribute('aria-pressed', openName === 'less'); $('#b-chk').setAttribute('aria-pressed', openName === 'chk'); }
  $('#b-case').onclick = () => ws.on ? ws.close() : ws.open();
  document.querySelectorAll('#tools button').forEach(b => b.onclick = () => /parts|code/.test(b.dataset.t) ? openP(b.dataset.t) : setTool(b.dataset.t)); document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => openP(openName));
  $('#b-les').onclick = () => openP('less'); $('#b-chk').onclick = () => openP('chk'); $('#undo').onclick = () => travel(undo, redo); $('#redo').onclick = () => travel(redo, undo); $('#fit').onclick = () => fit(); $('#topv').onclick = () => fit(1.555); $('#night').onclick = () => setLight((night + 1) % 3, true); $('#snd').onclick = e => { sound = !sound; $('#snd').setAttribute('aria-pressed', sound); $('#sndw').setAttribute('d', sound ? 'M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12' : 'M17 9.5l5 5M22 9.5l-5 5'); };

  // список деталей із мініатюрами
  let pics = null; function shots() {
    if (pics) return; pics = {}; try { const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(168, 138, false); r.outputEncoding = T.sRGBEncoding; const s = new T.Scene(); s.environment = MD.env(r); const c = new T.PerspectiveCamera(26, 168 / 138, 1, 600); const l = new T.DirectionalLight('#fff', 1.3); l.position.set(-3, 8, 5); s.add(new T.HemisphereLight('#fff', '#99a', 0.5), l);
      for (const k in DEFS) { const m = MD.build({ type: k, props: { ...(DEFS[k].def || {}) }, s: {} }); s.add(m.g); m.g.updateMatrixWorld(true); const b = new T.Box3(); m.g.traverse(o => o.isMesh && b.expandByObject(o)); const sp = b.getBoundingSphere(new T.Sphere()), d = sp.radius / Math.sin(13 * Math.PI / 180) * 0.92; c.position.set(sp.center.x + d * 0.35, sp.center.y + d * 0.62, sp.center.z + d * 0.7); c.lookAt(sp.center); r.render(s, c); pics[k] = r.domElement.toDataURL(); s.remove(m.g); } r.dispose(); r.forceContextLoss(); } catch { }
  }
  function partList() { shots(); const q = $('#find').value.trim().toLowerCase(); let h = ''; for (const c in CATS) { const l = Object.values(DEFS).filter(d => d.cat === c && (!q || (d.name + ' ' + d.desc + ' ' + CATS[c]).toLowerCase().includes(q))); if (l.length) h += `<h3>${CATS[c]}</h3>` + l.map(d => `<button class="pt" data-k="${d.id}"><img alt="" src="${pics[d.id] || ''}"><span style="color:inherit"><b>${d.name}</b><span>${d.desc}</span></span></button>`).join(''); } $('#plist').innerHTML = h || '<p class="note" style="padding:12px 4px">Такої деталі немає. Спробуйте коротше слово, наприклад «датчик».</p>'; }
  $('#find').oninput = partList; let grab = null;
  $('#plist').addEventListener('pointerdown', e => { const b = e.target.closest('.pt'); if (b && e.pointerType === 'mouse' && e.button === 0) grab = b.dataset.k; });
  addEventListener('pointermove', e => { if (!grab) return; if (typeof grab === 'string') { if (e.target.closest && e.target.closest('#p-parts')) return; if (tool !== 'hand') setTool('hand'); const h = onPlane(e, 3.3); const p = addPart(grab, h ? [Math.round(h.x), Math.round(h.z)] : [0, 0]); sync(); grab = p; beginDrag(p, e, true); } else if (drag) moveDrag(e); });
  addEventListener('pointerup', () => { if (grab && typeof grab !== 'string') { drag = null; changed(); props(); } grab = null; });
  $('#plist').addEventListener('click', e => { const b = e.target.closest('.pt'); if (!b) return; if (tool !== 'hand') setTool('hand'); addPart(b.dataset.k); changed(); props(); if (Phone.small()) openP('parts'); });

  let howTab = Phone.small() ? '' : 'pins';
  function props() {
    const el = $('#prop'), p = part(sel), w = !p && P.wires.find(x => x.id === sel), blocked = openName && openName !== 'parts' || (openName && Phone.small()); el.hidden = !(p || w) || !!blocked || !!ws && ws.on && !(ws.step === 4 && !Phone.small()); if (el.hidden) return;
    const X = '<button class="ic x" id="px" aria-label="Закрити"><svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    if (w) { el.innerHTML = `${X}<h2>Дріт</h2><p class="note">${esc(pinText(w.a))} → ${esc(pinText(w.b))}</p><div id="cols">${COL.map(c => `<button style="background:${c}" data-c="${c}" aria-label="Колір" aria-pressed="${c === w.c}"></button>`).join('')}</div><div class="row" style="margin-top:12px"><button class="btn" id="pd">Прибрати дріт</button></div>`; el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { w.c = b.dataset.c; changed(x => x === w); props(); }); }
    else {
      const d = DEFS[p.type]; if (el.dataset.id === p.id && el.contains(document.activeElement) && document.activeElement.type === 'range') return; el.dataset.id = p.id;
      el.innerHTML = `${X}<h2>${d.name}</h2><p class="note">${d.desc}</p><div id="live"></div>${d.note ? `<p class="note">${esc(d.note(p))}</p>` : ''}${(d.props || []).map(q => `<label>${q.label}${q.type === 'value' ? valueField(q, +p.props[q.k]) : q.type === 'range' ? `<output>${p.props[q.k]} ${q.unit}</output><input type="range" id="pr-${q.k}" data-k="${q.k}" min="${q.min}" max="${q.max}" step="${q.step}" value="${p.props[q.k]}">` : `<select id="pr-${q.k}" data-k="${q.k}">${Object.entries(q.opts).sort((a, b) => a[0] - b[0] || 0).map(([v, n]) => `<option value="${v}"${String(p.props[q.k]) === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`}</label>`).join('')}<div class="row" style="margin-top:12px">${d.mcu ? '<button class="btn main" id="pc">Код</button>' : ''}${d.press ? '<button class="btn main" id="pp">Натиснути</button>' : ''}<button class="btn" id="pr">Повернути</button><button class="btn" id="pd">Прибрати</button></div>`;
      el.querySelectorAll('.val').forEach(w => { const q = d.props.find(x => x.k === w.dataset.v), i = w.querySelector('input'), u = w.querySelector('select'), set = () => { const n = parseFloat(i.value.replace(/\s/g, '').replace(',', '.')); if (n > 0) { p.props[q.k] = +Math.max(q.min, Math.min(q.max, n * q.units[u.value][1])).toPrecision(6); changed(() => false); } props(); }; i.onchange = set; u.onchange = set; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); }; });
      el.querySelectorAll('[data-k]').forEach(i => { const q = d.props.find(x => x.k === i.dataset.k); i.oninput = () => { p.props[q.k] = isNaN(+i.value) ? i.value : +i.value; if (q.type === 'range') i.previousElementSibling.textContent = `${i.value} ${q.unit}`; dirty = true; if (!sim.running && sim.meter) sim.build(); if (q.type === 'select') { if (p.s) p.s.burnt = false; changed(() => false); props(); } }; i.onchange = commit; });
      if (d.mcu) $('#pc').onclick = () => { brdId = p.id; openP('code'); }; if (d.press) { const b = $('#pp'); b.onpointerdown = () => { p.s.down = true; dirty = true; }; b.onpointerup = b.onpointerleave = b.onblur = () => { p.s.down = false; dirty = true; }; b.onkeydown = e => { if (/Enter| /.test(e.key)) p.s.down = true; }; b.onkeyup = () => { p.s.down = false; }; } $('#pr').onclick = () => rotate(p); live();
    }
    if (p && (P.burn || []).some(b => b[0] === p.id)) { const b = document.createElement('button'); b.className = 'btn red'; b.style.cssText = 'margin-top:10px;width:100%'; b.textContent = DEFS[p.type].solder ? 'Відновити п’ятачки' : 'Замінити на нову'; b.onclick = () => { P.burn = P.burn.filter(x => x[0] !== p.id); changed(); props(); }; el.append(b); }
    if (p) { // довідка: підключення, інструкція, код
      const h = document.createElement('section'), g = Guide.get(p, P), T3 = [['pins', 'Підключення'], ['how', 'Інструкція'], ...(g.code ? [['code', 'Код']] : [])]; h.id = 'how'; el.append(h);
      const draw = () => {
        const k = T3.some(q => q[0] === howTab) ? howTab : howTab && 'how'; h.classList.toggle('open', !!k); h.innerHTML = `<div class="seg">${T3.map(([v, n]) => `<button type="button" data-h="${v}" aria-pressed="${v === k}">${n}</button>`).join('')}</div>${k === 'pins' ? Info.html(p, P) : k === 'how' ? `<p class="nt">${esc(g.how)}</p><ol>${g.steps.map(q => `<li>${esc(q)}</li>`).join('')}</ol>${g.expect ? `<p class="nt"><b>${g.code ? 'Що побачите' : 'Код'}.</b> ${esc(g.expect)}</p>` : ''}${g.lib ? `<p class="nt"><b>Бібліотека:</b> ${esc(g.lib)}.</p>` : g.code ? '<p class="nt">Бібліотека не потрібна.</p>' : ''}` : k === 'code' ? `<p class="note">${g.have ? `Приклад для ${esc(g.name)}${g.wired ? ', виводи взято з вашої схеми' : '. Деталь ще не під’єднана, тому виводи з розділу «Підключення»'}.` : 'Плати на столі немає, тому приклад для Arduino Uno.'}${g.lib ? ` Бібліотека: ${esc(g.lib)}.` : ''}</p><pre class="cd" tabindex="0" aria-label="Приклад коду">${color(g.code)}</pre><div class="row">${g.brd ? '<button type="button" class="btn main" data-put>Поставити в плату</button>' : ''}<button type="button" class="btn" data-cp>Скопіювати</button></div>` : ''}`;
        h.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { const was = h.classList.contains('open'); howTab = Phone.small() && howTab === b.dataset.h ? '' : b.dataset.h; hover = null; marks(); draw(); if (!was && Phone.small()) h.scrollIntoView({ block: 'start' }); });
        h.querySelectorAll('[data-pin]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.title = 'Показати вивід на столі'; b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; h.querySelectorAll('[data-pin]').forEach(x => x.setAttribute('aria-pressed', x === b && on)); hover = on ? [p.id, +b.dataset.pin] : null; marks(); }; });
        const put = h.querySelector('[data-put]'), cp = h.querySelector('[data-cp]'); if (cp) cp.onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(g.code); ok = true; } catch { const t = document.createElement('textarea'); t.value = g.code; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch { } t.remove(); } toast(ok ? 'Код скопійовано' : 'Не вдалося скопіювати. Виділіть код і скопіюйте вручну', !ok); };
        if (put) put.onclick = () => { const m = part(g.brd); if (!m) return; clearTimeout(ct); commit(); m.code = g.code; brdId = m.id; commit(); if (openName === 'code') codeOpen(); const was = sim.running; if (was) { stop(); start(); } toast(was ? 'Скетч замінено й запущено. Старий поверне «Скасувати»' : 'Скетч у платі. Натисніть «Запустити». Старий поверне «Скасувати»'); };
      }; draw(); }
    $('#pd').onclick = () => del(sel); $('#px').onclick = () => { sel = null; props(); marks(); };
  }
  // поле «число + одиниця»: показуємо в найбільшій одиниці, де значення не менше за 1
  function valueField(q, v) { let k = 0; q.units.forEach((u, i) => { if (v >= u[1] * 0.9999) k = i; }); return `<span class="val" data-v="${q.k}"><input id="pr-${q.k}" type="text" inputmode="decimal" autocomplete="off" value="${String(+(v / q.units[k][1]).toPrecision(6)).replace('.', ',')}"><select id="pu-${q.k}" aria-label="Одиниця">${q.units.map((u, i) => `<option value="${i}"${i === k ? ' selected' : ''}>${u[0]}</option>`).join('')}</select></span>`; }
  function live() { const p = part(sel), l = $('#live'); if (!p || !l) return; const t = sim.running && p.s ? p.s.info || '' : ''; if (l.textContent !== t) l.textContent = t; }

  // тестер і підказки інструментів
  function hud() {
    const h = $('#hud'); h.hidden = tool === 'hand'; if (tool === 'wire') h.innerHTML = `<p>${wireA ? 'Торкніться другої точки. Esc скасовує' : 'Торкніться отвору або виводу, з якого піде дріт'}</p>`;
    if (tool === 'iron') h.innerHTML = `<p>${heat ? { a: 'Гріється… тримайте', b: 'Припій розтанув, можна відпускати', c: '<b style="color:var(--red)">Досить! Зараз перегрієте</b>' }[heat.st || 'a'] : wireA ? 'Тепер притисніть паяльник до виводу іншої деталі й тримайте: між ними ляже дріт. Esc скасовує' : 'Притисніть до виводу або п’ятачка й тримайте, доки коло стане зеленим'}</p>`; if (tool === 'pump') h.innerHTML = '<p>Торкніться краплі припою, щоб зняти її разом із дротом</p>';
    if (tool === 'meter') { const m = sim.meter; h.innerHTML = `<div class="seg">${[['V', 'V', 'вольти'], ['A', 'A', 'ампери'], ['R', 'Ω', 'оми']].map(([k, s, n]) => `<button data-m="${k}" aria-label="${n}" aria-pressed="${m.mode === k}">${s}</button>`).join('')}</div><span class="val" id="mv"></span><p id="mh">${m.pts.length === 0 ? 'Торкніться точки червоним щупом' : m.pts.length === 1 ? 'Тепер чорним' : m.mode === 'A' ? 'Амперметр вмикають у розрив кола' : m.mode === 'R' ? 'Опір міряють, коли живлення вимкнене' : 'Новий дотик почне спочатку'}</p>`; h.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { m.mode = b.dataset.m; m.val = null; sim.build(); hud(); dirty = true; }); meterText(true); }
  }
  const si = (v, u) => { const a = Math.abs(v), f = (x, s) => { const q = Math.abs(x); return x.toFixed(q >= 100 ? 0 : q >= 10 ? 1 : 2).replace('.', ',') + ' ' + s + u; }; return u === 'Ω' ? (a >= 1e6 ? f(v / 1e6, 'M') : a >= 1e3 ? f(v / 1e3, 'k') : f(v, '')) : u === 'A' ? (a >= 1 ? f(v, '') : f(v * 1000, 'm')) : a < 0.2 ? f(v * 1000, 'm') : f(v, ''); };
  let mtLast = ''; function meterText(force) {
    const m = sim.meter, s = !m ? 'off' : m.val === null || m.val === undefined ? '0,00' : Number.isNaN(m.val) ? 'вимкніть' : m.val === Infinity ? 'OL' : si(Math.abs(m.val) < 5e-4 && m.mode === 'V' || Math.abs(m.val) < 1e-6 && m.mode === 'A' ? 0 : m.val, m.mode === 'R' ? 'Ω' : m.mode); const e = $('#mv'); if (e && m) e.textContent = s; if (s === mtLast && !force) return; mtLast = s;
    const c = R.meterT.ctx; c.fillStyle = m ? '#bcd3a4' : '#8d9a86'; c.fillRect(0, 0, 512, 200); if (m) { c.fillStyle = '#1a2415'; c.font = '600 92px "JetBrains Mono",monospace'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText(s, 490, 108, 470); } R.meterT.needsUpdate = true; R.dial.rotation.y = m ? { V: 0.9, A: 0, R: -0.9 }[m.mode] : 2.6; dirty = true;
  }

  // код
  const src = $('#src'), hl = $('#hl'); const mcus = () => P.parts.filter(p => DEFS[p.type].mcu);
  function codeOpen() { const l = mcus(); if (!l.some(p => p.id === brdId)) brdId = l[0] ? l[0].id : null; $('#brd').innerHTML = l.length ? l.map((p, i) => `<option value="${esc(p.id)}"${p.id === brdId ? ' selected' : ''}>${DEFS[p.type].name}${l.length > 1 ? ' №' + (i + 1) : ''}</option>`).join('') : '<option>На столі немає плати</option>'; const p = part(brdId); src.disabled = !p; const v = p ? p.code : '// Додайте Arduino або ESP із панелі «Деталі»'; if (src.value !== v) src.value = v; paint(); }
  const KW = /^(void|int|long|short|unsigned|signed|float|double|bool|boolean|byte|char|word|String|const|static|volatile|if|else|for|while|do|switch|case|default|break|continue|return|struct|enum|true|false|u?int(8|16|32)_t|size_t|Servo|DHT|LiquidCrystal_I2C|Adafruit_\w+)$/, KF = new Set([...Object.keys(Bench.HOST.builtins), 'setup', 'loop', 'Serial', 'WiFi', 'ledcAttach', 'ledcWrite', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN']);
  const color = s => s.replace(/(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|^[ \t]*#[^\n]*)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\b\d[\w.]*)|([A-Za-z_]\w*)|([&<>])/gm, (m, c, q, n, w) => c ? `<span class="c">${esc(m)}</span>` : q ? `<span class="s">${esc(m)}</span>` : n ? `<span class="n">${m}</span>` : w ? KW.test(w) ? `<span class="k">${w}</span>` : KF.has(w) ? `<span class="f">${w}</span>` : w : esc(m));
  function paint(er) { const s = src.value; hl.innerHTML = color(s) + '\n'; $('#ln').innerHTML = s.split('\n').map((_, i) => i + 1 === er ? `<b>${i + 1}</b>` : i + 1).join('\n'); dirty = true; lapT = 0; }
  let ct; src.oninput = () => { const p = part(brdId); if (!p) return; p.code = src.value; $('#err').hidden = true; paint(); clearTimeout(ct); ct = setTimeout(commit, 500); if (sim.running) footerSync('Перезапустити'); };
  src.onkeydown = e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '  '); } else if (e.key === 'Enter' && !e.ctrlKey) { const i = src.selectionStart, l = src.value.slice(0, i).split('\n').pop(), ind = /^\s*/.exec(l)[0] + (/\{\s*$/.test(l) ? '  ' : ''); if (ind) { e.preventDefault(); document.execCommand('insertText', false, '\n' + ind); } } else if (e.key === 'Enter') { e.preventDefault(); stop(); start(); } else if (e.key === 'Escape') src.blur(); };
  $('#brd').onchange = e => { clearTimeout(ct); commit(); brdId = e.target.value; $('#err').hidden = true; codeOpen(); };
  // монітор тримається останнього рядка, доки ви самі не прокрутите вгору
  const out = $('#out'); let stick = true; out.addEventListener('scroll', () => { if (out.clientHeight) stick = out.scrollHeight - out.scrollTop - out.clientHeight < 40; }); new ResizeObserver(() => { if (stick) out.scrollTop = out.scrollHeight; }).observe(out);
  let log = '', logD = false; function serial(p, s) { if (!+p.props.usb) return; log += s; if (log.length > 12000) log = log.slice(-9000); logD = true; } $('#clr').onclick = () => { log = ''; logD = stick = true; dirty = true; };
  $('#snf').onsubmit = e => { e.preventDefault(); const p = part(brdId) || mcus()[0], v = $('#sni').value; if (p && !+p.props.usb) toast('USB-кабель від’єднано: плата не почує повідомлення'); else if (p && p.m) { p.m.rx += v + '\n'; $('#sni').value = ''; } else toast('Спершу запустіть схему'); };

  // пуск
  let restart = false; function footerSync(t) { restart = !!t; const on = sim && sim.running; $('#run').classList.toggle('on', on && !t); $('#runt').textContent = t || (on ? 'Зупинити' : 'Запустити'); $('#runi').setAttribute('d', on && !t ? 'M2 2h12v12H2z' : 'M3 1l12 7-12 7z'); }
  function start() {
    clearTimeout(ct); commit(); log = ''; logD = true; out.textContent = ''; $('#err').hidden = true; if (!P.parts.some(p => !DEFS[p.type].board)) { toast('Стіл порожній. Візьміть деталь або відкрийте готову схему'); return; }
    Phone.awake(true); if (!sim.start()) { Phone.awake(false); const e = sim.errs[0]; brdId = e.id; openP('code', true); paint(e.line); $('#err').textContent = `Рядок ${e.line}: ${e.m}`; $('#err').hidden = false; $('#ed').scrollTop = Math.max(0, e.line * 21 - 120); footerSync(); return; }
    footerSync(); if (openName === 'code') paint(); lessonTick(); dirty = true;
  }
  function stop(q) { if (sim && sim.running) { sim.stop(); Phone.awake(false); footerSync(); if (!q) lessonTick(); hush(); dirty = true; } }
  function toggle() { audio(); if (sim.running && !restart) stop(); else { stop(); start(); } } $('#run').onclick = toggle;
  function toast(m, bad, id) { const t = $('#toasts'), b = document.createElement('button'); b.className = 'toast' + (bad ? ' bad' : ''); b.textContent = m; b.onclick = () => { if (id && part(id)) { sel = id; if (tool !== 'hand') setTool('hand'); props(); marks(); } b.remove(); }; t.append(b); while (t.children.length > 3) t.firstChild.remove(); setTimeout(() => b.remove(), bad ? 9000 : 4500); }

  // звук
  let ac, osc = new Map(); function audio() { if (ac || !sound) return; try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } const hush = () => { osc.forEach(o => o.g.gain.value = 0); };
  function hiss(len, f, vol) { if (!ac || !sound) return; const n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; g.gain.value = vol; s.connect(q).connect(g).connect(ac.destination); s.start(); }
  // потік звуку з I2S: шматки по 40 мс стають у чергу один за одним
  const spk = new Map(); function stream(id, f, rate) { if (!ac || !sound || rate < 8000) return; let q = spk.get(id); if (!q || q.rate !== rate) spk.set(id, q = { rate, buf: [], n: 0, next: 0 }); q.buf.push(f); q.n += f.length; }
  function pour() { for (const q of spk.values()) { if (!sound) { q.buf = []; q.n = 0; continue; } if (q.n < q.rate * 0.04) continue; const b = ac.createBuffer(1, q.n, q.rate), d = b.getChannelData(0); let i = 0; for (const f of q.buf) { d.set(f, i); i += f.length; } q.buf = []; q.n = 0; const t = ac.currentTime; if (q.next < t + 0.01) q.next = t + 0.07; if (q.next > t + 0.6) continue; const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 0.45; s.buffer = b; s.connect(g).connect(ac.destination); s.start(q.next); q.next += b.duration; } }
  // справжній мікрофон для INMP441: лише коли його вибрано і схема працює
  let mic = null; async function micOn() {
    if (mic) return; const me = mic = { off: false }; try {
      audio(); if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); if (me.off) { st.getTracks().forEach(t => t.stop()); return; }
      const an = ac.createAnalyser(); an.fftSize = 8192; const src = ac.createMediaStreamSource(st); src.connect(an); Object.assign(me, { st, src, an, tmp: new Float32Array(8192), last: ac.currentTime, data: { buf: new Float32Array(ac.sampleRate), w: 0, r: 0, rate: ac.sampleRate } });
    } catch { if (!me.off) toast('Браузер не дав доступу до мікрофона. Дозвольте його в налаштуваннях сайту або виберіть інший звук', true); }
  }
  function micOff() { if (!mic) return; mic.off = true; if (mic.st) { mic.st.getTracks().forEach(t => t.stop()); mic.src.disconnect(); } mic = null; if (sim) sim.mic = null; }
  function micTick() { const want = sim.running && P.parts.some(p => p.type === 'inmp441' && p.props.src === 'mic'); if (!want) { micOff(); return; } if (!mic) micOn(); if (!mic || !mic.an) return; const t = ac.currentTime, n = Math.min(8192, Math.round((t - mic.last) * ac.sampleRate)); if (n < 1) return; mic.last = t; mic.an.getFloatTimeDomainData(mic.tmp); const d = mic.data; for (let i = 8192 - n; i < 8192; i++) d.buf[d.w++ % d.buf.length] = mic.tmp[i]; sim.mic = d; }
  function beep() { if (!ac) return; pour(); for (const p of P.parts) if (p.type === 'buzzer' || p.type === 'speaker') { const f = sound && sim.running && p.s.freq || 0; let o = osc.get(p.id); if (!o) { if (!f) continue; const n = ac.createOscillator(), g = ac.createGain(); n.type = 'square'; g.gain.value = 0; n.connect(g).connect(ac.destination); n.start(); o = { n, g }; osc.set(p.id, o); } if (f) o.n.frequency.setTargetAtTime(f, ac.currentTime, 0.003); o.g.gain.setTargetAtTime(f ? 0.035 : 0, ac.currentTime, 0.006); } }

  // перевірка
  function checkOpen() { const l = check(P, sim.running || sim.warns.size ? sim : null), b = $('#cbody'); b.innerHTML = l.length ? l.map((q, i) => `<button class="iss" data-i="${i}">${q.id && part(q.id) ? `<b>${DEFS[part(q.id).type].name}</b>` : ''}${esc(q.m)}</button>`).join('') + '<p class="note">Торкніться зауваження, щоб побачити деталь на столі.</p>' : '<p style="padding:4px 4px 10px"><b>Помилок не видно.</b> Живлення є, ніжки підключені, скетч збирається. Запускайте.</p>'; b.querySelectorAll('.iss').forEach(x => x.onclick = () => { const id = l[x.dataset.i].id; if (id && part(id)) { sel = id; const p = part(id), f = foot(p); marks(); fly({ ...view, x: (f[0] + f[1]) / 2 + (!Phone.small() ? 8 : 0), z: (f[2] + f[3]) / 2, d: 70 }); } }); }

  // уроки
  const LS = () => { const N = () => netlist(P), of = t => P.parts.filter(p => p.type === t); return { sucked: () => sucked, soldered: t => { return of(t).some(p => DEFS[t].pins.every((_, i) => (p.l || []).includes(i))); }, running: () => sim.running, panel: () => openName, lit: () => sim.running && of('led').some(p => p.s.lum > 0.3), plug: t => of(t).some(p => plugged(p, HM) && DEFS[t].pins.every((_, i) => HM.has(pinPos(p, i).join()))), joined: (a, an, b, bn) => { const n = N(), ks = (t, m) => of(t).flatMap(p => DEFS[t].pins.map((q, i) => !m || q.n === m ? n.net(p, i) : null).filter(Boolean)); const s = new Set(ks(b, bn)); return ks(a, an).some(k => s.has(k)); }, metered: t => { const m = sim.meter; if (!m || m.pts.length < 2) return false; const n = N(), k = m.pts.map(q => n.net(part(q[0]), q[1])); return of(t).some(p => { const z = DEFS[t].pins.map((_, i) => n.net(p, i)); return k[0] !== k[1] && k.every(x => z.includes(x)); }); } }; };
  function lessons() { const b = $('#lbody'); if (!lesson) { $('#lt').textContent = 'Уроки'; b.innerHTML = '<p class="note" style="padding:0 4px 10px">Кроки відмічаються самі, коли ви робите їх на столі.</p>' + LESSONS.map((l, i) => `<button class="les" data-i="${i}"><b>${l.name}</b><span>${l.desc}, ${l.steps.length} ${l.steps.length < 5 ? 'кроки' : 'кроків'}</span></button>`).join(''); b.querySelectorAll('.les').forEach(x => x.onclick = () => { const l = LESSONS[x.dataset.i]; lesson = { l, at: 0 }; sucked = false; undo.push(saved); redo.length = 0; setProject(l.load !== undefined ? make(EX[l.load]) : { name: l.name, parts: [], wires: [] }); hist(); lessons(); lessonTick(); }); return; }
    const { l, at } = lesson; $('#lt').textContent = l.name; b.innerHTML = `<ol class="st">${l.steps.map((s, i) => `<li class="${i < at ? 'ok' : i === at ? 'now' : ''}">${s.t}</li>`).join('')}</ol>${at >= l.steps.length ? '<p style="padding:10px 4px"><b>Урок пройдено.</b> Схема лишилася на столі, з нею можна гратися далі.</p>' : ''}<button class="btn" id="lq">Усі уроки</button>`; $('#lq').onclick = () => { lesson = null; lessons(); }; }
  function lessonTick() { if (!lesson || !sim) return; const S = LS(), a = lesson.at; while (lesson.at < lesson.l.steps.length && lesson.l.steps[lesson.at].ok(P, S)) lesson.at++; if (a !== lesson.at) { if (openName === 'less') lessons(); else toast(lesson.at >= lesson.l.steps.length ? 'Урок пройдено' : 'Крок виконано. Далі: ' + lesson.l.steps[lesson.at].t); } }

  // бібліотека
  const lib = $('#lib'), CL = { board: '#0f6b70', mount: '#f1efe9', light: '#ff5a48', disp: '#22252a', input: '#7fb0ff', sens: '#e8c79c', act: '#f3c93a', power: '#22252b', pass: '#dcc294', chip: '#22252b' };
  function mini(c, pr) { const W = c.width = 540, H = c.height = 246, x = c.getContext('2d'); let b = [1e9, -1e9, 1e9, -1e9]; const F = pr.parts.map(p => { const f = foot(p); b = [Math.min(b[0], f[0]), Math.max(b[1], f[1]), Math.min(b[2], f[2]), Math.max(b[3], f[3])]; return f; }); const k = Math.min((W - 36) / (b[1] - b[0]), (H - 30) / (b[3] - b[2])), X = v => W / 2 + (v - (b[0] + b[1]) / 2) * k, Z = v => H / 2 + (v - (b[2] + b[3]) / 2) * k; x.fillStyle = '#1c56a6'; x.fillRect(0, 0, W, H); const by = new Map(pr.parts.map(p => [p.id, p])); x.lineCap = 'round'; pr.parts.map((p, i) => [p, F[i]]).sort((a, z) => (DEFS[z[0].type].board ? 1 : 0) - (DEFS[a[0].type].board ? 1 : 0)).forEach(([p, f]) => { x.fillStyle = p.type === 'led' ? { red: '#ff3a2c', yellow: '#ffc400', green: '#2bd45a', blue: '#3f7bff', white: '#fff' }[p.props.c] : CL[DEFS[p.type].cat]; const r = Math.min(9, (f[1] - f[0]) * k / 2, (f[3] - f[2]) * k / 2); x.beginPath(); const [l, t, w, h] = [X(f[0]), Z(f[2]), (f[1] - f[0]) * k, (f[3] - f[2]) * k]; x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.fill(); }); pr.wires.forEach(w => { const a = pinPos(by.get(w.a[0]), w.a[1]), d = pinPos(by.get(w.b[0]), w.b[1]); x.strokeStyle = w.c; x.lineWidth = 3; x.beginPath(); x.moveTo(X(a[0]), Z(a[1])); x.quadraticCurveTo((X(a[0]) + X(d[0])) / 2, (Z(a[1]) + Z(d[1])) / 2 - 12, X(d[0]), Z(d[1])); x.stroke(); }); }
  function openLib() { if (!$('#exs').children.length) { $('#exs').innerHTML = EX.map((e, i) => `<button class="ex" data-i="${i}"><canvas aria-hidden="true"></canvas><div><b>${e.name}</b><span>${e.desc}</span></div></button>`).join(''); $('#exs').querySelectorAll('.ex').forEach(b => { mini(b.querySelector('canvas'), make(EX[b.dataset.i])); b.onclick = () => { load(make(EX[b.dataset.i])); audio(); start(); }; }); } $('#save').value = P.name || ''; $('#link').hidden = true; mine(); lib.showModal(); }
  function load(o) { lesson = null; clearTimeout(ct); commit(); undo.push(saved); redo.length = 0; setProject(o); hist(); if (lib.open) lib.close(); if (openName === 'code') codeOpen(); else if (openName) openP(openName, true); if (tool !== 'hand') setTool('hand'); props(); }
  // «Мої схеми»: на сервері, якщо людина увійшла, інакше в цьому браузері
  const mineL = () => { const l = store.get('mine', []); return Array.isArray(l) ? l : []; };
  async function mine() {
    const box = $('#mine'), user = Cloud.user, row = (id, n, d) => `<div class="mi"><button class="btn" data-o="${id}">${esc(n)}${d ? `<small>${esc(d)}</small>` : ''}</button><button class="btn" data-d="${id}" aria-label="Видалити ${esc(n)}">Видалити</button></div>`;
    $('#where').textContent = user ? `Схеми зберігаються в акаунті ${user.login} і доступні на всіх ваших пристроях.` : 'Схеми зберігаються лише в цьому браузері. Увійдіть, щоб мати їх на всіх пристроях.';
    if (!user) { const l = mineL(); box.innerHTML = l.map((m, i) => row(i, m.name)).join(''); box.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const o = sane(l[b.dataset.o]); if (o) load(o); }); box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { l.splice(b.dataset.d, 1); store.set('mine', l); mine(); }); return; }
    try {
      const { projects } = await Cloud.get('/api/projects'); if (Cloud.user !== user) return; box.innerHTML = projects.map(p => row(p.id, p.name, new Date(p.updatedAt).toLocaleDateString('uk-UA'))).join('') || '<p class="note">Тут з’являться збережені схеми.</p>';
      box.querySelectorAll('[data-o]').forEach(b => b.onclick = async () => { try { const { project } = await Cloud.get('/api/projects/' + b.dataset.o), o = sane(project.data); if (o) { o.name = project.name; load(o); } } catch (e) { toast(e.message, true); } });
      box.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { if (b.dataset.sure === undefined) { b.dataset.sure = ''; b.textContent = 'Точно?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Видалити'; }, 3000); return; } try { await Cloud.del('/api/projects/' + b.dataset.d); mine(); } catch (e) { toast(e.message, true); } });
    } catch (e) { box.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
  }
  $('#b-lib').onclick = openLib; $('#libx').onclick = () => lib.close(); lib.onclick = e => { if (e.target === lib) lib.close(); };
  $('#saveb').onclick = async () => {
    P.name = $('#save').value.trim() || 'Без назви'; commit();
    if (Cloud.user) { try { await Cloud.post('/api/projects', ser(P)); } catch (e) { toast(e.message, true); return; } } else { const l = mineL().filter(m => m.name !== P.name); l.unshift(ser(P)); store.set('mine', l); }
    mine(); toast('Збережено: ' + P.name);
  };
  $('#newb').onclick = () => { load({ name: 'Без назви', parts: [], wires: [] }); openP('parts', true); };
  $('#expb').onclick = () => { const u = URL.createObjectURL(new Blob([JSON.stringify(ser(P), null, 1)], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = (P.name || 'схема').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.voltyk.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
  $('#impb').onclick = () => $('#impf').click();
  $('#impf').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let o = null; try { o = f.size < 1e6 ? sane(JSON.parse(await f.text())) : null; } catch { } if (o) load(o); else toast('Це не файл схеми', true); };
  $('#shb').onclick = async () => {
    if (!Cloud.user) { lib.close(); account('Щоб створити посилання, увійдіть або зареєструйтеся.'); return; }
    try { const { id } = await Cloud.post('/api/shares', ser(P)), l = $('#link'); l.value = location.origin + '/s/' + id; l.hidden = false; l.select(); let ok = false; try { await navigator.clipboard.writeText(l.value); ok = true; } catch { } $('#shb').textContent = ok ? 'Скопійовано' : 'Створено'; setTimeout(() => $('#shb').textContent = 'Створити посилання', 3000); } catch (e) { toast(e.message, true); }
  };

  /* ---------- акаунт ---------- */
  const auth = $('#auth'); $('#authx').onclick = () => auth.close(); auth.onclick = e => { if (e.target === auth) auth.close(); };
  const field = (id, label, type, ac) => `<label>${label}<input id="${id}" type="${type}" autocomplete="${ac}" required${type === 'password' && ac === 'new-password' ? ' minlength="8"' : ''} maxlength="200"></label>`;
  function submit(fn) { const f = $('#authb form'), b = f.querySelector('button[type=submit]'); f.onsubmit = async e => { e.preventDefault(); b.disabled = true; try { await fn(); } catch (x) { const m = $('#authe'); m.textContent = x.message; m.hidden = false; } b.disabled = false; }; }
  async function signedIn() { // локальні схеми переносимо в акаунт, якщо там ще немає таких назв
    $('#acc').classList.add('on'); auth.close(); const l = mineL(); let n = 0;
    try { const have = new Set((await Cloud.get('/api/projects')).projects.map(p => p.name)), left = []; for (const m of l) { const o = sane(m); if (!o) continue; if (have.has(o.name)) { left.push(m); continue; } await Cloud.post('/api/projects', o); n++; } store.set('mine', left); } catch (e) { toast(e.message, true); }
    toast(n ? `Вітаю, ${Cloud.user.login}! Схем перенесено в акаунт: ${n}` : `Вітаю, ${Cloud.user.login}!`);
  }
  function account(note = '', mode = 'login') {
    const b = $('#authb'), err = '<p class="msg" id="authe" role="alert" hidden></p>', reg = Cloud.registration;
    if (Cloud.user) {
      $('#autht').textContent = Cloud.user.login; b.innerHTML = `<p class="note">Ваші схеми зберігаються на сервері.</p><div class="row"><button class="btn main" id="a-lib">Мої схеми</button><button class="btn" id="a-out">Вийти</button></div><h3 class="sec">Змінити пароль</h3><form>${field('a-cur', 'Поточний пароль', 'password', 'current-password')}${field('a-new', 'Новий пароль, від 8 знаків', 'password', 'new-password')}${err}<div class="row"><button class="btn" type="submit">Змінити</button><button class="btn" type="button" id="a-del">Видалити акаунт</button></div></form>`;
      $('#a-lib').onclick = () => { auth.close(); openLib(); }; $('#a-out').onclick = async () => { try { await Cloud.logout(); } catch (e) { toast(e.message, true); return; } $('#acc').classList.remove('on'); auth.close(); toast('Ви вийшли з акаунта'); };
      submit(async () => { await Cloud.post('/api/password', { current: $('#a-cur').value, password: $('#a-new').value }); auth.close(); toast('Пароль змінено'); });
      $('#a-del').onclick = async e => { const m = $('#authe'); if (e.target.dataset.sure === undefined) { e.target.dataset.sure = ''; e.target.textContent = 'Видалити назавжди'; m.textContent = 'Акаунт, усі схеми й посилання зникнуть без повернення. Введіть поточний пароль і натисніть ще раз.'; m.hidden = false; return; } try { await Cloud.post('/api/account/delete', { current: $('#a-cur').value }); Cloud.user = null; $('#acc').classList.remove('on'); auth.close(); toast('Акаунт видалено'); } catch (x) { m.textContent = x.message; } };
    } else {
      const up = mode === 'up' && reg; $('#autht').textContent = up ? 'Новий акаунт' : 'Вхід'; b.innerHTML = `${note ? `<p class="note">${esc(note)}</p>` : ''}<form>${field('a-log', 'Логін', 'text', 'username')}${field('a-pas', up ? 'Пароль, від 8 знаків' : 'Пароль', 'password', up ? 'new-password' : 'current-password')}${err}<div class="row"><button class="btn main" type="submit">${up ? 'Зареєструватися' : 'Увійти'}</button>${reg ? `<button class="btn" type="button" id="a-sw">${up ? 'Я вже маю акаунт' : 'Створити акаунт'}</button>` : ''}</div></form>`;
      if (reg) $('#a-sw').onclick = () => account(note, up ? 'login' : 'up'); submit(async () => { await Cloud.sign(up ? 'register' : 'login', $('#a-log').value, $('#a-pas').value); await signedIn(); });
    }
    if (!auth.open) auth.showModal();
  }
  $('#acc').onclick = () => account(); Cloud.ready.then(() => $('#acc').classList.toggle('on', !!Cloud.user));

  // екран ноутбука
  let lapT = 0; function laptop(t) {
    if (t - lapT < 250) return; lapT = t; const c = R.lapT.ctx, p = part(brdId) || mcus()[0], on = sim.running, F = (w, z, m) => { c.font = `${w} ${z}px ${m ? '"JetBrains Mono",monospace' : 'Onest,Arial'}`; }, T2 = (s, x, y, k) => { c.fillStyle = k; c.fillText(s, x, y); };
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#101a2e'; c.fillRect(0, 0, 1280, 760);
    c.fillStyle = '#1a2742'; c.fillRect(0, 0, 1280, 58); c.fillStyle = on ? '#ff5b4a' : '#2fc36b'; c.beginPath(); c.arc(40, 29, 17, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); if (on) c.rect(33, 22, 14, 14); else { c.moveTo(35, 20); c.lineTo(49, 29); c.lineTo(35, 38); } c.fill();
    F(600, 24); T2(p ? DEFS[p.type].name : 'Плату не вибрано', 76, 30, '#fff'); c.textAlign = 'right'; F(500, 20); T2(P.name || '', 1256, 30, '#a9bbdc'); c.textAlign = 'left';
    c.fillStyle = '#0c1526'; c.fillRect(0, 58, 54, 700); F(400, 21, 1);
    (p ? p.code : '').split('\n').slice(0, 15).forEach((l, i) => { const y = 82 + i * 27; T2(String(i + 1).padStart(2), 14, y, '#566a92'); let x = 70; (l.match(/\/\/.*|#.*|"[^"]*"|\w+|\s+|[^\w\s]/g) || []).forEach(w => { if (x > 1250) return; T2(w, x, y, /^(\/\/|#)/.test(w) ? '#7488b0' : w[0] === '"' ? '#7fe0a4' : /^\d/.test(w) ? '#ffb36b' : KW.test(w) ? '#d59bff' : KF.has(w) ? '#8cb9ff' : '#dfe8fa'); x += c.measureText(w).width; }); });
    c.fillStyle = '#0a1120'; c.fillRect(0, 492, 1280, 230); c.fillStyle = '#1a2742'; c.fillRect(0, 492, 1280, 36); F(600, 19); T2('Монітор порту', 18, 511, '#dfe8fa'); F(400, 21, 1); log.split('\n').slice(log.endsWith('\n') ? -8 : -7).filter((l, i, q) => i < q.length - 1 || l).forEach((l, i) => T2(l.slice(0, 92), 18, 546 + i * 26, '#7fe0a4'));
    const usb = p && +p.props.usb; c.fillStyle = usb ? '#1c56a6' : '#8c2f22'; c.fillRect(0, 722, 1280, 38); F(500, 20); T2(!p ? 'Немає плати' : usb ? 'USB під’єднано, ' + (on ? 'скетч працює' : 'готово до пуску') : 'USB-кабель від’єднано', 18, 742, '#fff'); R.lapT.needsUpdate = true; }

  /* ---------- цикл ---------- */
  let last = performance.now(), lt = 0, lag = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (goal) { let m = 0; for (const k in goal) { const d = goal[k] - view[k]; view[k] += d * Math.min(1, dt * 7); m = Math.max(m, Math.abs(d) / (k === 'a' || k === 'e' ? 0.01 : 1)); } if (m < 0.1) { Object.assign(view, goal); goal = null; } camUpd(); }
    heatTick(performance.now()); if (smoke.length) smokeStep(dt); micTick(); ws.tick(dt);
    if (sim.running) { lag = Math.min(60, lag + dt * 1000); const t0 = performance.now(); while (lag >= 1) { sim.tick(); lag--; if (performance.now() - t0 > 14) { lag = 0; break; } } dirty = true; beep(); }
    if (now - lt > 120) { lt = now; if (sim.meter) meterText(); else if (mtLast !== 'off') meterText(); if (sim.running) { live(); if (lesson) lessonTick(); } if (logD) { logD = false; const y = out.scrollTop; out.textContent = log; out.scrollTop = stick ? out.scrollHeight : y; } }
    if (dirty) { dirty = false; for (const p of P.parts) V3.get(p.id).upd(sim.running && !!p.s); laptop(now); shine(); rn.render(sc, cam); Phone.after(cv); }
  }
  // майстерня корпусів: у цьому режимі ті самі деталі й дроти стоять у коробці, а схема працює далі
  ws = Workshop({ $, esc, toast, view, sc, R, rn, cam, V3, wires3, usb3, sol3, ray, setRay, store, part, sync, commit, get P() { return P; }, get running() { return sim.running; }, prog: k => { const t = k === null ? '' : k + ' %', o = $('#csp'); if (o.textContent !== t) o.textContent = t; }, retype(id, t) { P.parts = P.parts.map(p => p.id === id ? { ...p, type: t, s: undefined, props: { ...p.props } } : p); changed(); }, scheme(n, cs) { const o = make(EX.find(e => e.name === n)); o.case = Case.clean(cs); load(o); }, dirty: () => { dirty = true; }, marks, fly: v => fly(v), jump: v => { goal = null; Object.assign(view, v); camUpd(); },
    replace() { P.parts.forEach(place); wires(); blobs(); marks(); dirty = true; }, offset(x, y) { off = [x, y]; resize(); }, bounds(q, m) { lim = q; dMax = m; }, enter() { if (openName) openP(openName); if (tool !== 'hand') setTool('hand'); sel = null; props(); btns(); }, leave() { sync(); props(); btns(); },
    corner(q) { const x = q ? 250 : 0; sun.position.x = -50 + x; sun.target.position.x = 12 + x; sun.target.updateMatrixWorld(); light(); if (q && night) { hemi.intensity = 0.8; sun.intensity = 1.1; } } });
  window.bench = { frame, ws, get sim() { return sim; }, get P() { return P; }, load: i => { load(make(EX[i])); start(); }, view, setTool, openP, fit, light: v => { night = +v; light(); }, pinW, part, cam };
  function boot() {
    const root = document.documentElement.dataset.theme; night = Math.min(2, Math.max(0, Number(store.get('night', root ? root === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches)) || 0)); const was = sane(store.get('last', null)); light(); resize(); hist();
    setProject(was && was.parts.length ? was : make(EX[0]), { fit: false }); fit(0.56, -66); if (goal) { Object.assign(view, goal); goal = null; camUpd(); } setTool('hand'); meterText(true); rn.setAnimationLoop(frame); if (document.fonts) document.fonts.ready.then(() => { dirty = true; lapT = 0; });
  }
  // посилання /s/<id> відкриває копію чужої схеми
  async function shared() { const m = /^\/s\/([\w-]+)$/.exec(location.pathname); if (!m) return; history.replaceState(null, '', '/'); try { const o = sane((await Cloud.get('/api/shares/' + m[1])).data); if (!o) throw new Error('Схему за посиланням пошкоджено'); load(o); toast('Відкрито схему за посиланням: ' + o.name); } catch (e) { toast(e.message, true); } }
  boot(); shared();
}
