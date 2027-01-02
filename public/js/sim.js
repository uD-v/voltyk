// Деталі (виводи, властивості, електрична модель), бібліотеки Arduino і розрахунок схеми.
// Одиниця довжини 2,54 мм: усі виводи стоять у цілих координатах, тому точно лягають в отвори макетки.
(function (G) {
  'use strict';
  const { Cpp } = G;
  const row = (names, x0, z, dx = 1) => names.map((n, i) => ({ n, x: x0 + i * dx, z }));
  const bond = (pins, g) => pins.map(p => { for (const k in g) if (g[k].includes(p.n)) p.b = k; return p; });
  const range = (k, label, min, max, step, unit) => ({ k, label, type: 'range', min, max, step, unit });
  // число з одиницями: значення зберігаємо в базовій одиниці
  const value = (k, label, min, max, units) => ({ k, label, type: 'value', min, max, units });
  const select = (k, label, opts) => ({ k, label, type: 'select', opts });
  const num = v => String(+v.toPrecision(4)).replace('.', ',');
  const fmtR = r => r >= 1e6 ? num(r / 1e6) + ' МОм' : r >= 1e3 ? num(r / 1e3) + ' кОм' : num(r) + ' Ом';
  const fmtC = c => c >= 0.1 ? num(c) + ' мкФ' : c >= 1e-4 ? num(c * 1e3) + ' нФ' : num(c * 1e6) + ' пФ';
  const OHM = [['Ом', 1], ['кОм', 1e3], ['МОм', 1e6]], FAR = [['пФ', 1e-6], ['нФ', 1e-3], ['мкФ', 1]];
  // справжній опір трохи відрізняється від написаного, але в кожного резистора лишається сталим
  const spread = id => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ h >>> 15) >>> 0) / 2147483648 - 1; };
  const realR = p => p.props.r * (1 + spread(p.id) * 0.8 * (+(p.props.tol ?? 5)) / 100);
  // кольорові смуги: 4 смуги показують дві значущі цифри, 5 і 6 — три
  const BANDS = ['чорний', 'коричневий', 'червоний', 'оранжевий', 'жовтий', 'зелений', 'синій', 'фіолетовий', 'сірий', 'білий', 'золотий', 'сріблястий'], TOLB = { 10: 11, 5: 10, 2: 2, 1: 1, 0.5: 5, 0.25: 6, 0.1: 7 };
  function bands(props) {
    const n = +(props.bands ?? 4), dg = n === 4 ? 2 : 3, r = +props.r; let e = Math.floor(Math.log10(r) + 1e-9) - dg + 1, m = Math.round(r / 10 ** e); if (m >= 10 ** dg) { m = Math.round(m / 10); e++; } while (e < -2) { m = Math.round(m / 10); e++; } while (e > 9) { m *= 10; e--; }
    const l = [...String(m).padStart(dg, '0')].map(Number); l.push(e >= 0 ? e : e === -1 ? 10 : 11, TOLB[props.tol ?? 5]); if (n === 6) l.push(1); return { l, shown: m * 10 ** e };
  }
  function breadboard(cols) {
    const p = [], o = Math.floor(cols / 2);
    for (let c = 1; c <= cols; c++) {
      const x = c - o;
      p.push({ n: 'T+' + c, x, z: -9, b: 'T+' }, { n: 'T-' + c, x, z: -8, b: 'T-' }, { n: 'B+' + c, x, z: 7, b: 'B+' }, { n: 'B-' + c, x, z: 8, b: 'B-' });
      'abcde'.split('').forEach((r, i) => p.push({ n: r + c, x, z: -6 + i, b: 't' + c }));
      'fghij'.split('').forEach((r, i) => p.push({ n: r + c, x, z: 1 + i, b: 'b' + c }));
    }
    return p;
  }
  const VF = { red: 1.9, yellow: 2.05, green: 2.2, blue: 3.0, white: 3.0 };
  const LOW = (s, k, x, tau) => s[k] = (s[k] || 0) + (x - (s[k] || 0)) * Math.min(1, 0.001 / tau);
  // модуль із живленням: споживає струм, стежить, чи є напруга
  const mod = (vcc, gnd, r = 800, min = 3) => ({
    stamp(p, c) { c.R(c.n(p, vcc), c.n(p, gnd), r); },
    post(p, c) { const v = c.v(c.n(p, vcc)) - c.v(c.n(p, gnd)); p.s.on = LOW(p.s, 'vp', v, 0.004) > min; if (v < -1) c.warn(p, 'Живлення підключено навпаки: поміняйте VCC і GND'); if (v > 6.5) c.warn(p, `Забагато вольтів для модуля: ${v.toFixed(1)} В, а треба 5`); }
  });
  const out = (p, c, sig, gnd, v, r = 200) => c.V(c.n(p, sig), c.n(p, gnd), v, r);
  const ledE = (p, c, k, a, b, vf) => c.D(p, k, c.n(p, a), c.n(p, b), vf, 14);
  const ledP = (p, c, k, a, b) => {
    const i = LOW(p.s, 'i' + k, Math.max(0, p.s[k + 'i'] || 0), 0.05);
    if (i > 0.09 && !p.s.burnt) { p.s.burnt = true; c.warn(p, `Світлодіод згорів: крізь нього йшло ${Math.round(i * 1000)} мА. Поставте послідовно резистор 220 Ом`); }
    else if (i > 0.03) c.warn(p, `Крізь світлодіод іде ${Math.round(i * 1000)} мА, а можна до 20. Додайте резистор 220 Ом`);
    return i;
  };
  const uno = [...row(['SCL', 'SDA', 'AREF', 'GND', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'], -6, -10), ...row(['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'], 5, -10),
    ...row(['IOREF', 'RST', '3V3', '5V', 'GND2', 'GND3', 'VIN'], -2, 9), ...row(['A0', 'A1', 'A2', 'A3', 'A4', 'A5'], 7, 9)];
  const nano = [...row(['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST2', 'D0', 'D1'], -7, -3), ...row(['D13', '3V3', 'AREF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND2', 'VIN'], -7, 3)];
  const mcuBond = { GND: ['GND', 'GND2', 'GND3'], A4: ['A4', 'SDA'], A5: ['A5', 'SCL'], V: ['5V', 'IOREF'] };
  const seq = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, f(i)]));
  // мікроконтролери: номер виводу у скетчі -> назва ніжки, напруга логіки, АЦП
  const AVR = { vcc: 5, np: 22, gpio: seq(22, i => i < 14 ? 'D' + i : 'A' + (i - 14)), adc: [1023, 5], ain: i => i >= 14 && i < 22, pwm: i => [3, 5, 6, 9, 10, 11].includes(i), led: 13, sda: 18, scl: 19 };
  const E32 = { vcc: 3.3, np: 40, w32: true, gpio: { 0: 'BOOT', 1: 'TX0', 3: 'RX0', 16: 'RX2', 17: 'TX2', 36: 'VP', 39: 'VN', ...Object.fromEntries([2, 4, 5, 12, 13, 14, 15, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35].map(i => [i, 'D' + i])) }, adc: [4095, 3.3], ain: i => [0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39].includes(i), pwm: i => i < 34, led: 2, sda: 21, scl: 22, inOnly: 34, wifi: true };
  const E82 = { vcc: 3.3, np: 18, w32: true, gpio: { 16: 'D0', 5: 'D1', 4: 'D2', 0: 'D3', 2: 'D4', 14: 'D5', 12: 'D6', 13: 'D7', 15: 'D8', 1: 'TX', 3: 'RX', 17: 'A0' }, adc: [1023, 3.3], ain: i => i === 17 || i === 0, pwm: i => i < 17, led: 2, ledInv: true, sda: 4, scl: 5, wifi: true };
  const S3L = [4, 5, 6, 7, 15, 16, 17, 18, 8, 3, 46, 9, 10, 11, 12, 13, 14], S3R = [1, 2, 42, 41, 40, 39, 38, 37, 36, 35, 0, 45, 48, 47, 21, 20, 19];
  // rgb: вбудований WS2812 на GPIO48; RGB_BUILTIN у ядрі Arduino має окремий номер, щоб digitalWrite теж умів його засвітити
  const ES3 = { vcc: 3.3, np: 49, w32: true, gpio: { 43: 'TX', 44: 'RX', ...Object.fromEntries([...S3L, ...S3R].map(i => [i, String(i)])) }, adc: [4095, 3.3], ain: i => i >= 1 && i <= 20, pwm: () => true, rgb: 48, rgbPin: 97, sda: 8, scl: 9, wifi: true };
  const pinName = (p, i) => DEFS[p.type].mc.gpio[i] || 'GPIO' + i;
  const mcu = {
    stamp(p, c) {
      const g = c.n(p, 'GND'), v5 = c.n(p, '5V'); if (!c.running) return;
      // живлення: USB, або стабілізатор від VIN, або 5 В просто на вивід 5V
      const usb = +p.props.usb; if (usb) c.V(v5, g, 5, 0.25); else if (p.s.reg) { c.V(v5, g, 5, 0.3); c.R(c.n(p, 'VIN'), g, 150); } else c.R(v5, g, 120);
      if (!p.s.pw) return; c.V(c.n(p, '3V3'), g, 3.3, 0.6);
      const m = p.m; if (!m) return; const H = m.mc.vcc;
      for (let i = 0; i < m.mc.np; i++) {
        const n = m.nn[i]; if (n === -2 || n === undefined) continue;
        if (m.mode[i] === 1) c.V(n, g, m.lvl[i] ? H : 0, 25); else if (m.mode[i] === 2) c.V(n, g, H, 35000); else c.R(n, g, 1e8);
      }
    },
    post(p, c) {
      const m = p.m; if (!m) return; const g = c.v(c.n(p, 'GND')), H = m.mc.vcc, usb = +p.props.usb, vin = 'VIN' in DEFS[p.type].pi && c.n(p, 'VIN') !== -2 ? c.v(c.n(p, 'VIN')) - g : 0, u5 = c.v(c.n(p, '5V')) - g;
      p.s.reg = !usb && vin > 6.5; p.s.pw = !!usb || p.s.reg || (c.n(p, '5V') !== -2 && u5 > 3.5); p.s.info = usb ? 'живлення від USB' : p.s.pw ? (p.s.reg ? 'живлення від VIN' : 'живлення на 5V') : 'немає живлення';
      if (vin > 15) c.warn(p, 'На VIN забагато вольтів: до 12 В'); if (!usb && u5 > 6) c.warn(p, `На вивід 5V подано ${u5.toFixed(1)} В: плата згорить. Батарею на 6–12 В вмикають у VIN`); if (!p.s.pw) return;
      for (let i = 0; i < m.mc.np; i++) {
        const n = m.nn[i]; if (n === -2 || n === undefined) continue; if (H < 5 && c.v(n) - g > 4.2) c.warn(p, `На вивід ${pinName(p, i)} приходить ${(c.v(n) - g).toFixed(1)} В, а ESP витримує лише 3,3. Потрібен подільник напруги`); if (m.mode[i] !== 1) continue;
        const cur = ((m.lvl[i] ? H : 0) - (c.v(n) - g)) / 25; const a = LOW(m, 'c' + i, Math.abs(cur), 0.05);
        if (a > 0.04) c.warn(p, `Вивід ${pinName(p, i)} перевантажено: ${Math.round(a * 1000)} мА, а можна до 40`);
      }
      const amp = (k, e, q) => c.n(p, k) === -2 ? 0 : (e - (c.v(c.n(p, k)) - g)) / q, a = LOW(m, 'supply', Math.max(usb || p.s.reg ? amp('5V', 5, 0.25) : 0, amp('3V3', 3.3, 0.6)), 0.03); p.s.led = LOW(m, 'lb', +!!m.lvl[m.mc.led] ^ +!!(m.mc.ledInv && m.mode[m.mc.led] === 1), 0.02);
      if (a > 1.2) c.warn(p, 'Коротке замикання: живлення з’єднано з GND майже напряму. Перевірте дроти');
    }
  };
  const around = (r, l) => l.map(([n, a]) => ({ n, x: +(r * Math.cos(a * Math.PI / 180)).toFixed(3), z: +(r * Math.sin(a * Math.PI / 180)).toFixed(3) })); // виводи кільця рівно посередині між світлодіодами
  const bat = (name, desc, v, r, pins) => ({ name, desc, cat: 'power', pins: row(['+', '−'], pins[0], pins[1], pins[2] || 1), pinY: 2,
    stamp(p, c) { if (c.running) c.V(c.n(p, '+'), c.n(p, '−'), v, r); }, post(p, c) { if (!c.running) return; const i = c.n(p, '+') === -2 || c.n(p, '−') === -2 ? 0 : LOW(p.s, 'i', (v - (c.v(c.n(p, '+')) - c.v(c.n(p, '−')))) / r, 0.03); p.s.info = `${(i * 1000).toFixed(1)} мА`; if (i > 2.5) c.warn(p, 'Батарею закорочено: + з’єднано з − майже напряму'); } });
  const temp = range('t', 'Температура', -10, 60, 0.5, '°C'), hum = range('h', 'Вологість', 0, 100, 1, '%');
  const SEG = 'ABCDEFG'.split('').concat('DP');

  const CATS = { board: 'Плати', mount: 'Монтаж', light: 'Світло і звук', disp: 'Екрани', input: 'Кнопки й ручки', sens: 'Датчики', act: 'Мотори й реле', power: 'Живлення', pass: 'Радіодеталі', chip: 'Мікросхеми' };
  const DEFS = {
    uno: { name: 'Arduino Uno', desc: 'ATmega328P, 5 В, живлення від USB', cat: 'board', pins: bond(uno, mcuBond), pinY: 3.6, mcu: true, mc: AVR, ...mcu },
    nano: { name: 'Arduino Nano', desc: 'те саме, але стає в макетку', cat: 'board', pins: bond(nano, mcuBond), plug: true, mcu: true, mc: AVR, ...mcu },
    esp32: { name: 'ESP32 DevKit', desc: '240 МГц, 3,3 В, Wi-Fi і Bluetooth', cat: 'board', plug: true, mcu: true, mc: E32, ...mcu, pins: bond([...row(['EN', 'VP', 'VN', 'D34', 'D35', 'D32', 'D33', 'D25', 'D26', 'D27', 'D14', 'D12', 'D13', 'GND', '5V'], 7, -5, -1), ...row(['3V3', 'GND2', 'D15', 'D2', 'D4', 'RX2', 'TX2', 'D5', 'D18', 'D19', 'D21', 'RX0', 'TX0', 'D22', 'D23'].reverse(), 7, 4, -1)], mcuBond) },
    esp32s3: { name: 'ESP32-S3 DevKitC', desc: '240 МГц, 3,3 В, Wi-Fi, RGB на платі', cat: 'board', plug: true, mcu: true, mc: ES3, ...mcu, pins: bond([...row(['3V3', '3V32', 'RST', ...S3L.map(String), '5V', 'GND'], 10, -5, -1), ...row(['GND2', 'TX', 'RX', ...S3R.map(String), 'GND3', 'GND4'], 10, 5, -1)], { GND: ['GND', 'GND2', 'GND3', 'GND4'], V3: ['3V3', '3V32'] }) },
    d1mini: { name: 'ESP8266 D1 mini', desc: '80 МГц, 3,3 В, Wi-Fi', cat: 'board', plug: true, mcu: true, mc: E82, ...mcu, pins: [...row(['RST', 'A0', 'D0', 'D5', 'D6', 'D7', 'D8', '3V3'], 3, -5, -1), ...row(['TX', 'RX', 'D1', 'D2', 'D3', 'D4', 'GND', '5V'], 3, 4, -1)] },
    bb400: { name: 'Макетна плата 400', desc: '30 рядів і дві пари шин', cat: 'mount', pins: breadboard(30), pinY: 3.3, board: true },
    bb830: { name: 'Макетна плата 830', desc: '63 ряди і дві пари шин', cat: 'mount', pins: breadboard(63), pinY: 3.3, board: true },

    pcb: { name: 'Плата під пайку', desc: '24×18 отворів, з’єднує лише припій', cat: 'mount', pinY: 3.35, board: true, solder: true, pins: [...'ABCDEFGHIJKLMNOPQR'].flatMap((r, i) => Array.from({ length: 24 }, (_, c) => ({ n: r + (c + 1), x: c - 11, z: i - 8 }))) },

    led: { name: 'Світлодіод', desc: 'довга ніжка — плюс', cat: 'light', plug: true, pins: row(['+', '−'], 0, 0), def: { c: 'red' },
      props: [select('c', 'Колір', { red: 'червоний', yellow: 'жовтий', green: 'зелений', blue: 'синій', white: 'білий' })],
      stamp(p, c) { if (!p.s.burnt) ledE(p, c, 'd', '+', '−', VF[p.props.c]); }, post(p, c) { if (p.s.burnt) p.s.dI = 0; const i = p.s.burnt ? 0 : ledP(p, c, 'd'); p.s.lum = Math.min(1.3, Math.sqrt(i / 0.012)); p.s.info = p.s.burnt ? 'згорів' : `${(i * 1000).toFixed(1)} мА`; } },
    rgb: { name: 'RGB-світлодіод', desc: 'спільний мінус, 4 ніжки', cat: 'light', plug: true, pins: row(['R', '−', 'G', 'B'], -1, 0),
      stamp(p, c) { if (p.s.burnt) return; ledE(p, c, 'r', 'R', '−', 1.9); ledE(p, c, 'g', 'G', '−', 2.9); ledE(p, c, 'b', 'B', '−', 3); },
      post(p, c) { p.s.rgb = ['r', 'g', 'b'].map(k => p.s.burnt ? 0 : Math.min(1, Math.sqrt(ledP(p, c, k) / 0.013))); } },
    buzzer: { name: 'Зумер', desc: 'пасивний або активний', cat: 'light', plug: true, pins: row(['+', '−'], -1, 0, 2), def: { k: 'passive' }, props: [select('k', 'Тип', { passive: 'пасивний, грає tone()', active: 'активний, пищить сам' })],
      stamp(p, c) { c.R(c.n(p, '+'), c.n(p, '−'), 150); },
      post(p, c) { const v = c.v(c.n(p, '+')) - c.v(c.n(p, '−')), a = LOW(p.s, 'a', Math.abs(v), 0.02); p.s.freq = a < 0.6 ? 0 : p.props.k === 'active' ? (a > 2 ? 2300 : 0) : c.tone(p, ['+', '−']); p.s.info = p.s.freq ? Math.round(p.s.freq) + ' Гц' : 'тихо'; } },
    speaker: { name: 'Динамік 4 Ом, 3 Вт', desc: 'грає через підсилювач MAX98357A', cat: 'light', pins: row(['+', '−'], -1, 11, 2), pinY: 1.6,
      stamp(p, c) { c.R(c.n(p, '+'), c.n(p, '−'), 4); },
      post(p, c) { const v = c.v(c.n(p, '+')) - c.v(c.n(p, '−')), a = LOW(p.s, 'a', Math.abs(v), 0.02); p.s.freq = a > 0.15 ? c.tone(p, ['+', '−']) : 0; p.s.lvl = (p.s.lvl || 0) * 0.985; const k = Math.max(p.s.lvl, p.s.freq ? Math.min(1, a / 2) : 0); p.s.info = k > 0.004 ? `гучність ${Math.round(Math.min(1, k) * 100)} %` : 'тихо'; if (Math.abs(LOW(p.s, 'dc', v, 0.4)) > 1.5) c.warn(p, 'На динамік іде постійна напруга: він лише гріється. Потрібен звуковий сигнал'); } },
    max98357: { name: 'Підсилювач MAX98357A', desc: 'I2S, моно, до 3 Вт', cat: 'light', plug: true, pins: [...row(['LRC', 'BCLK', 'DIN', 'GAIN', 'SD', 'GND', 'VIN'], -3, 0), { n: '+', x: -0.5, z: -7.5, y: 1.8 }, { n: '−', x: 0.5, z: -7.5, y: 1.8 }], need: ['LRC', 'BCLK', 'DIN', 'GND', 'VIN', '+', '−'],
      note: () => 'GAIN вільний: 9 дБ, на GND: 12 дБ, на VIN: 6 дБ. SD на GND вимикає звук.',
      stamp(p, c) { const g = c.n(p, 'GND'), v = c.n(p, 'VIN'); c.R(v, g, 5 / (0.003 + 0.5 * Math.min(1, p.s.lvl || 0))); c.R(c.n(p, 'SD'), v, 1e6); c.R(c.n(p, 'GAIN'), g, 1e7); },
      post(p, c) { const g = c.v(c.n(p, 'GND')), v = LOW(p.s, 'vp', c.v(c.n(p, 'VIN')) - g, 0.004), at = k => c.n(p, k) === -2 ? null : c.v(c.n(p, k)) - g, sd = at('SD'), gn = at('GAIN'); if (v < -1) c.warn(p, 'Живлення підключено навпаки: поміняйте VIN і GND'); if (v > 5.7) c.warn(p, `Для MAX98357A забагато вольтів: ${v.toFixed(1)}, а можна до 5,5`);
        p.s.on = v > 2.4 && !(sd !== null && sd < 0.16); p.s.ch = sd === null ? 'mix' : sd > 1.4 ? 'L' : sd > 0.77 ? 'R' : 'mix'; p.s.gain = gn === null ? 9 : gn < 0.4 ? 12 : gn > v - 0.6 ? 6 : 9; p.s.lvl = (p.s.lvl || 0) * 0.985; p.s.info = v <= 2.4 ? 'немає живлення' : !p.s.on ? 'вимкнено через SD' : p.s.lvl > 0.004 ? 'грає' : 'чекає на I2S'; } },
    inmp441: { name: 'Мікрофон INMP441', desc: 'цифровий, I2S, 3,3 В', cat: 'light', plug: true, pins: [...row(['L/R', 'WS', 'SCK'], -1, -2), ...row(['GND', 'VDD', 'SD'], -1, 2)], need: ['L/R', 'WS', 'SCK', 'SD', 'GND', 'VDD'], def: { src: 'tone', f: 440, a: 40 }, props: [select('src', 'Що чути в кімнаті', { quiet: 'тиша', tone: 'рівний тон', beat: 'плескання в долоні', noise: 'шум', mic: 'ваш мікрофон' }), range('f', 'Висота тону', 50, 4000, 10, 'Гц'), range('a', 'Гучність', 0, 100, 1, '%')],
      note: p => p.props.src === 'mic' ? 'Звук обробляється лише у вашому браузері й нікуди не надсилається.' : 'L/R на GND: лівий канал, на VDD: правий.',
      stamp(p, c) { c.R(c.n(p, 'VDD'), c.n(p, 'GND'), 2300); }, post(p, c) { const g = c.v(c.n(p, 'GND')), v = LOW(p.s, 'vp', c.v(c.n(p, 'VDD')) - g, 0.004); p.s.on = v > 1.6; if (v < -1) c.warn(p, 'Живлення підключено навпаки: поміняйте VDD і GND'); if (v > 3.75) c.warn(p, `INMP441 живиться лише від 3,3 В, а отримав ${v.toFixed(1)}: згорить`); p.s.ch = c.n(p, 'L/R') !== -2 && c.v(c.n(p, 'L/R')) - g > 1.6 ? 'R' : 'L'; p.s.lvl = (p.s.lvl || 0) * 0.99; p.s.info = !p.s.on ? 'немає живлення' : p.s.used ? `слухає, ${p.s.ch === 'L' ? 'лівий' : 'правий'} канал` : 'скетч його не читає'; } },
    neo8: { name: 'Стрічка WS2812', desc: '8 кольорових світлодіодів', cat: 'light', pins: [['GND', -11, -1, 'g'], ['5V', -11, 1, 'v'], ['DIN', -11, 0], ['GND2', 11, -1, 'g'], ['5V2', 11, 1, 'v'], ['DOUT', 11, 0]].map(([n, x, z, b]) => ({ n, x, z, b })), pinY: 1, pads: true, neo: 8, ...mod('5V', 'GND', 120, 3.5) },
    neo16: { name: 'Кільце WS2812', desc: '16 кольорових світлодіодів', cat: 'light', pins: around(12.35, [['GND', 112.5], ['5V', 135], ['DIN', 90], ['DOUT', 67.5]]), pinY: 1, pads: true, neo: 16, ring: [11.7, 101.25], ...mod('5V', 'GND', 80, 3.5) },

    neo24: { name: 'Кільце WS2812, 24', desc: '24 кольорові світлодіоди, 66 мм', cat: 'light', pins: around(12.35, [['GND', 105], ['5V', 75], ['DIN', 120], ['DOUT', 60]]), pinY: 1, pads: true, neo: 24, ring: [11.6, 97.5], ...mod('5V', 'GND', 60, 3.5) },

    lcd: { name: 'Екран LCD 1602', desc: '2 рядки по 16 знаків, I2C 0x27', cat: 'disp', pins: ['GND', 'VCC', 'SDA', 'SCL'].map((n, i) => ({ n, x: -17, z: i - 2 })), pinY: 2, i2c: [0x27, 0x3f], ...mod('VCC', 'GND', 220, 4) },
    oled: { name: 'Екран OLED 0,96″', desc: '128×64 точки, I2C 0x3C', cat: 'disp', plug: true, pins: row(['GND', 'VCC', 'SCL', 'SDA'], -1, -5), i2c: [0x3c, 0x3d], ...mod('VCC', 'GND', 300, 2.8) },
    seg7: { name: 'Семисегментний індикатор', desc: 'одна цифра, спільний мінус', cat: 'disp', plug: true, pins: [...row(['G', 'F', '−', 'A', 'B'], -2, -3), ...row(['E', 'D', '−2', 'C', 'DP'], -2, 3)].map(q => (q.n[0] === '−' && (q.b = 'k'), q)),
      stamp(p, c) { if (!p.s.burnt) SEG.forEach(k => ledE(p, c, k, k, '−', 1.9)); }, post(p, c) { p.s.seg = SEG.map(k => p.s.burnt ? 0 : Math.min(1, Math.sqrt(ledP(p, c, k) / 0.01))); } },

    button: { name: 'Кнопка', desc: 'тактова, 4 ніжки', cat: 'input', plug: true, pins: [{ n: '1', x: -1, z: -1, b: 'l' }, { n: '2', x: 1, z: -1, b: 'r' }, { n: '1ʹ', x: -1, z: 2, b: 'l' }, { n: '2ʹ', x: 1, z: 2, b: 'r' }], press: true,
      stamp(p, c) { if (p.s.down) c.R(c.n(p, '1'), c.n(p, '2'), 0.05); } },
    sw: { name: 'Перемикач', desc: 'три виводи, середній спільний', cat: 'input', plug: true, pins: row(['1', 'C', '2'], -1, 0), def: { on: 0 }, toggle: 'on', props: [select('on', 'Положення', { 0: 'ліворуч: C з 1', 1: 'праворуч: C з 2' })],
      stamp(p, c) { c.R(c.n(p, 'C'), c.n(p, +p.props.on ? '2' : '1'), 0.05); } },
    pot: { name: 'Потенціометр', desc: '10 кОм, середній вивід — повзунок', cat: 'input', plug: true, pins: row(['1', 'W', '2'], -2, 0, 2), def: { v: 50 }, turn: 'v', props: [range('v', 'Поворот', 0, 100, 1, '%')],
      stamp(p, c) { const k = p.props.v / 100; c.R(c.n(p, '1'), c.n(p, 'W'), 10 + 9980 * k); c.R(c.n(p, 'W'), c.n(p, '2'), 10 + 9980 * (1 - k)); } },
    joy: { name: 'Джойстик', desc: 'дві осі та кнопка', cat: 'input', pins: ['GND', '5V', 'VRx', 'VRy', 'SW'].map((n, i) => ({ n, x: -7, z: i - 2 })), pinY: 1.6, def: { x: 50, y: 50, b: 0 }, props: [range('x', 'Вісь X', 0, 100, 1, '%'), range('y', 'Вісь Y', 0, 100, 1, '%'), select('b', 'Кнопка', { 0: 'відпущена', 1: 'натиснута' })],
      stamp(p, c) { const g = c.n(p, 'GND'), v = c.n(p, '5V'); [['VRx', p.props.x], ['VRy', p.props.y]].forEach(([n, k]) => { k /= 100; c.R(g, c.n(p, n), 10 + 9980 * k); c.R(c.n(p, n), v, 10 + 9980 * (1 - k)); }); if (+p.props.b) c.R(c.n(p, 'SW'), g, 1); } },

    ldr: { name: 'Фоторезистор', desc: 'що світліше, то менший опір', cat: 'sens', plug: true, pins: row(['1', '2'], 0, 0, 2), def: { lux: 300 }, props: [range('lux', 'Світло', 1, 1000, 1, 'лк')],
      stamp(p, c) { c.R(c.n(p, '1'), c.n(p, '2'), 10000 * Math.pow(p.props.lux / 10, -0.7)); }, info: p => fmtR(Math.round(10000 * Math.pow(p.props.lux / 10, -0.7))) },
    ntc: { name: 'Термістор', desc: 'NTC 10 кОм, B = 3950', cat: 'sens', plug: true, pins: row(['1', '2'], 0, 0, 2), def: { t: 25 }, props: [temp],
      stamp(p, c) { c.R(c.n(p, '1'), c.n(p, '2'), 1e4 * Math.exp(3950 * (1 / (p.props.t + 273.15) - 1 / 298.15))); } },
    lm35: { name: 'Датчик LM35', desc: '10 мВ на кожен градус', cat: 'sens', plug: true, pins: row(['VCC', 'OUT', 'GND'], -1, 0), def: { t: 24 }, props: [temp],
      stamp(p, c) { c.R(c.n(p, 'VCC'), c.n(p, 'GND'), 5e4); if (p.s.on) out(p, c, 'OUT', 'GND', Math.max(0, p.props.t * 0.01), 50); }, post: mod('VCC', 'GND').post },
    dht: { name: 'Датчик DHT22', desc: 'температура і вологість', cat: 'sens', plug: true, pins: row(['VCC', 'OUT', 'GND'], -1, 0), def: { t: 23, h: 45 }, props: [temp, hum], ...mod('VCC', 'GND', 3300, 2.8) },
    sonar: { name: 'Далекомір HC-SR04', desc: 'ультразвук, 2–400 см', cat: 'sens', plug: true, pins: row(['VCC', 'TRIG', 'ECHO', 'GND'], -1, 0), def: { d: 40 }, props: [range('d', 'Відстань до предмета', 2, 400, 1, 'см')], ...mod('VCC', 'GND', 500, 4) },
    pir: { name: 'Датчик руху PIR', desc: 'HC-SR501', cat: 'sens', plug: true, pins: row(['VCC', 'OUT', 'GND'], -1, 0), def: { m: 0 }, toggle: 'm', props: [select('m', 'Рух у кімнаті', { 0: 'нікого немає', 1: 'хтось ходить' })],
      stamp(p, c) { c.R(c.n(p, 'VCC'), c.n(p, 'GND'), 8e4); if (p.s.on) out(p, c, 'OUT', 'GND', +p.props.m ? 3.3 : 0, 1000); }, post: mod('VCC', 'GND').post },
    soil: { name: 'Вологість ґрунту', desc: 'аналоговий вихід', cat: 'sens', pins: row(['GND', 'VCC', 'AOUT'], -1, -12), pinY: 1, def: { w: 30 }, props: [range('w', 'Вологість ґрунту', 0, 100, 1, '%')],
      stamp(p, c) { c.R(c.n(p, 'VCC'), c.n(p, 'GND'), 1000); if (p.s.on) out(p, c, 'AOUT', 'GND', 3 - p.props.w * 0.018, 1000); }, post: mod('VCC', 'GND').post },

    servo: { name: 'Сервопривід SG90', desc: 'повертає на 0–180°', cat: 'act', pins: row(['GND', '5V', 'SIG'], -1, 9), pinY: 1.2,
      stamp(p, c) { c.R(c.n(p, '5V'), c.n(p, 'GND'), Math.abs((p.s.want ?? 90) - (p.s.ang ?? 90)) > 1 && p.s.on ? 25 : 800); },
      post(p, c) { mod('5V', 'GND', 0, 3.8).post(p, c); const a = c.servo(p, 'SIG'); if (a !== null) p.s.want = a; const cur = p.s.ang ?? 90, w = p.s.want ?? 90; if (p.s.on) p.s.ang = cur + Math.max(-0.5, Math.min(0.5, w - cur)); p.s.info = Math.round(p.s.ang ?? 90) + '°'; } },
    motor: { name: 'Мотор із пропелером', desc: '3–9 В, до 0,6 А', cat: 'act', pins: row(['+', '−'], -1, 8, 2), pinY: 1.2,
      stamp(p, c) { c.V(c.n(p, '+'), c.n(p, '−'), 0.02 * (p.s.w || 0), 12); },
      post(p, c) { const i = (c.v(c.n(p, '+')) - c.v(c.n(p, '−')) - 0.02 * (p.s.w || 0)) / 12; p.s.w = (p.s.w || 0) + (i * 1500 - (p.s.w || 0) * 0.35 - Math.sign(p.s.w || 0) * Math.min(8, Math.abs(p.s.w || 0))) * 0.01; p.s.rot = (p.s.rot || 0) + p.s.w * 0.001; LOW(p.s, 'i', i, 0.05); p.s.info = `${Math.round(Math.abs(p.s.w) * 9.55)} об/хв, ${(p.s.i * 1000).toFixed(0)} мА`; } },
    relay: { name: 'Реле 5 В', desc: 'вмикається рівнем HIGH', cat: 'act', pins: [...['VCC', 'GND', 'IN'].map((n, i) => ({ n, x: -10, z: i - 1 })), ...['NC', 'COM', 'NO'].map((n, i) => ({ n, x: 10, z: (i - 1) * 2 }))], pinY: 2,
      stamp(p, c) { c.R(c.n(p, 'VCC'), c.n(p, 'GND'), p.s.act ? 70 : 2000); c.R(c.n(p, 'IN'), c.n(p, 'GND'), 5000); c.R(c.n(p, 'COM'), c.n(p, p.s.act ? 'NO' : 'NC'), 0.05); },
      post(p, c) { mod('VCC', 'GND', 0, 3.6).post(p, c); p.s.act = p.s.on && c.v(c.n(p, 'IN')) - c.v(c.n(p, 'GND')) > 2.3; p.s.info = p.s.act ? 'увімкнене' : 'вимкнене'; } },

    bat9: bat('Батарейка «Крона»', '9 В', 9, 1.6, [-1, 11, 2]),
    bat3: bat('Дві батарейки AA', '3 В', 3, 0.5, [-1, 13, 2]),
    bat6: bat('Чотири батарейки AA', '6 В', 6, 0.8, [-1, 13, 2]),
    liion: bat('Акумулятор 18650', '3,7 В', 3.7, 0.1, [-1, 15, 2]),

    res: { name: 'Резистор', desc: 'будь-який опір, допуск і смуги', cat: 'pass', plug: true, pins: row(['1', '2'], -2, 0, 4), def: { r: 220, tol: 5, bands: 4 }, props: [value('r', 'Опір', 0.1, 1e8, OHM), select('tol', 'Допуск', { 10: '±10 %', 5: '±5 %', 2: '±2 %', 1: '±1 %', 0.5: '±0,5 %', 0.25: '±0,25 %', 0.1: '±0,1 %' }), select('bands', 'Кількість смуг', { 4: '4 смуги', 5: '5 смуг', 6: '6 смуг' })],
      note: p => { const b = bands(p.props); return `${fmtR(+p.props.r)} ±${num(+(p.props.tol ?? 5))} %, насправді ${fmtR(realR(p))}. Смуги: ${b.l.map(i => BANDS[i]).join(', ')}.${Math.abs(b.shown / p.props.r - 1) > 1e-6 ? ` Стількома смугами точніше не покажеш, вони означають ${fmtR(b.shown)}.` : ''}`; },
      stamp(p, c) { c.R(c.n(p, '1'), c.n(p, '2'), realR(p)); }, post(p, c) { const v = c.v(c.n(p, '1')) - c.v(c.n(p, '2')), i = v / realR(p), w = LOW(p.s, 'w', v * i, 0.05); LOW(p.s, 'i', i, 0.05); p.s.info = `${(Math.abs(p.s.i) * 1000).toFixed(2)} мА`; if (w > 0.4) c.warn(p, `Резистор гріється: ${w.toFixed(1)} Вт, а розрахований на 0,25`); } },
    ccap: { name: 'Керамічний конденсатор', desc: 'без полярності', cat: 'pass', plug: true, pins: row(['1', '2'], 0, 0), def: { c: 0.1 }, props: [value('c', 'Ємність', 1e-6, 100, FAR)], note: p => fmtC(+p.props.c),
      stamp(p, c) { c.V(c.n(p, '1'), c.n(p, '2'), p.s.v || 0, Math.max(0.05, c.dt / (p.props.c * 1e-6))); }, post(p, c) { if (c.dt < 1e-4) return; p.s.v = c.v(c.n(p, '1')) - c.v(c.n(p, '2')); p.s.info = p.s.v.toFixed(2) + ' В'; if (Math.abs(p.s.v) > 50) c.warn(p, 'Забагато вольтів для керамічного конденсатора: до 50 В'); } },
    cap: { name: 'Електролітичний конденсатор', desc: 'будь-яка ємність, має полярність', cat: 'pass', plug: true, pins: row(['+', '−'], 0, 0), def: { c: 100, v: 25 }, props: [value('c', 'Ємність', 0.1, 47000, [['нФ', 1e-3], ['мкФ', 1]]), select('v', 'Робоча напруга', { 6.3: '6,3 В', 10: '10 В', 16: '16 В', 25: '25 В', 35: '35 В', 50: '50 В', 100: '100 В' })],
      note: p => `Заряд при ${num(+(p.props.v ?? 25))} В: ${num(p.props.c * (p.props.v ?? 25) / 1000)} мКл`,
      stamp(p, c) { const C = p.props.c * 1e-6; c.V(c.n(p, '+'), c.n(p, '−'), p.s.v || 0, Math.max(0.05, c.dt / C)); }, post(p, c) { if (c.dt < 1e-4) return; p.s.v = c.v(c.n(p, '+')) - c.v(c.n(p, '−')); p.s.info = p.s.v.toFixed(2) + ' В'; if (p.s.v > (p.props.v ?? 25) * 1.02) c.warn(p, `Конденсатор розрахований на ${num(+(p.props.v ?? 25))} В, а на ньому ${p.s.v.toFixed(1)} В: може здутися`); if (p.s.v < -1.5) c.warn(p, 'Полярність конденсатора переплутано'); } },
    diode: { name: 'Діод 1N4007', desc: 'смужка — катод', cat: 'pass', plug: true, pins: row(['A', 'K'], -2, 0, 4), stamp(p, c) { c.D(p, 'd', c.n(p, 'A'), c.n(p, 'K'), 0.7, 0.3); }, post(p) { p.s.info = `${((p.s.di || 0) * 1000).toFixed(1)} мА`; } },
    npn: { name: 'Транзистор 2N2222', desc: 'NPN: емітер, база, колектор', cat: 'pass', plug: true, pins: row(['E', 'B', 'C'], -1, 0),
      stamp(p, c) { c.Q(p, c.n(p, 'B'), c.n(p, 'C'), c.n(p, 'E')); }, post(p) { p.s.info = ['закритий', 'частково відкритий', 'відкритий'][p.s.q || 0]; } },
    mos: { name: 'MOSFET IRLZ44N', desc: 'затвор, стік, витік', cat: 'pass', plug: true, pins: row(['G', 'D', 'S'], -1, 0),
      stamp(p, c) { c.R(c.n(p, 'G'), c.n(p, 'S'), 1e7); c.M(p, c.n(p, 'G'), c.n(p, 'D'), c.n(p, 'S')); }, post(p) { p.s.info = p.s.mo ? 'відкритий' : 'закритий'; } },
    ne555: { name: 'Таймер NE555', desc: 'мигає без Arduino', cat: 'chip', plug: true, pins: [...row(['VCC', 'DIS', 'THR', 'CTRL'], -1, -1), ...row(['GND', 'TRIG', 'OUT', 'RST'], -1, 2)],
      stamp(p, c) { const g = c.n(p, 'GND'), v = c.n(p, 'VCC'); c.R(v, g, 3000); if (!p.s.on) return; if (p.s.q) c.V(c.n(p, 'OUT'), v, -1.2, 10); else { c.V(c.n(p, 'OUT'), g, 0.1, 10); c.R(c.n(p, 'DIS'), g, 12); } },
      post(p, c) { const g = c.v(c.n(p, 'GND')), v = c.v(c.n(p, 'VCC')) - g; p.s.on = v > 4; if (v > 16) c.warn(p, 'Для NE555 забагато вольтів'); if (!p.s.on || c.dt < 1e-4) return; const tr = c.v(c.n(p, 'TRIG')) - g, th = c.v(c.n(p, 'THR')) - g; if (c.n(p, 'RST') !== -2 && c.v(c.n(p, 'RST')) - g < 0.7) p.s.q = 0; else if (c.n(p, 'TRIG') !== -2 && tr < v / 3) p.s.q = 1; else if (c.n(p, 'THR') !== -2 && th > v * 2 / 3) p.s.q = 0; p.s.info = p.s.q ? 'на виході HIGH' : 'на виході LOW'; } },
    hc595: { name: 'Регістр 74HC595', desc: '8 виходів по 3 дротах', cat: 'chip', plug: true, pins: [...row(['VCC', 'Q0', 'DS', 'OE', 'STCP', 'SHCP', 'MR', 'Q7ʹ'], -4, -1), ...row(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'GND'], -4, 2)],
      stamp(p, c) { const g = c.n(p, 'GND'); c.R(c.n(p, 'VCC'), g, 1e4); if (!p.s.on || (c.n(p, 'OE') !== -2 && p.s.oe)) return; for (let i = 0; i < 8; i++) c.V(c.n(p, 'Q' + i), g, (p.s.lat >> i) & 1 ? 5 : 0, 40); },
      post(p, c) { mod('VCC', 'GND', 0, 3).post(p, c); p.s.oe = c.v(c.n(p, 'OE')) > 2.5; } }
  };
  // модулі-плати: місце контакту зверху, де п'ятачок і підпис, а не на кінчику ніжки знизу
  for (const k of ['nano', 'esp32', 'esp32s3', 'd1mini', 'inmp441', 'max98357', 'oled']) DEFS[k].top = 2.12;
  for (const k in DEFS) { const d = DEFS[k]; d.id = k; if (d.mcu) { d.def = { usb: 1 }; d.props = [select('usb', 'USB-кабель', { 1: 'під’єднано до ноутбука', 0: 'від’єднано' })]; } d.pi = {}; d.pins.forEach((q, i) => { if (!(q.n in d.pi)) d.pi[q.n] = i; }); if (d.pinY === undefined) d.pinY = 0; }

  /* ---------- геометрія й з'єднання ---------- */
  const rot = (x, z, r) => { for (let i = 0; i < ((r % 4) + 4) % 4; i++) [x, z] = [-z, x]; return [x + 0, z + 0]; };
  const pinPos = (p, i) => { const q = DEFS[p.type].pins[i], [x, z] = rot(q.x, q.z, p.r); return [p.x + x, p.z + z]; };
  function holeMap(parts) { const m = new Map(); for (const p of parts) if (DEFS[p.type].board) DEFS[p.type].pins.forEach((q, i) => { const [x, z] = pinPos(p, i); m.set(x + ',' + z, { p, i }); }); return m; }
  const plugged = (p, hm) => DEFS[p.type].plug && DEFS[p.type].pins.some((q, i) => { const [x, z] = pinPos(p, i); return hm.has(x + ',' + z); });
  // у кожен отвір макетки влазить один вивід: або ніжка, або кінець дроту. Повертає координати зайнятих отворів (skip: деталь, яку не рахуємо)
  function busyHoles(proj, skip) {
    const hm = holeMap(proj.parts), by = new Map(proj.parts.map(p => [p.id, p])), k = new Set(), solid = key => { const h = hm.get(key); return h && !DEFS[h.p.type].solder; };
    for (const p of proj.parts) if (p.id !== skip && DEFS[p.type].plug) DEFS[p.type].pins.forEach((q, i) => { if (q.x % 1 !== 0) return; const key = pinPos(p, i).join(); if (solid(key)) k.add(key); });
    for (const w of proj.wires) for (const e of [w.a, w.b]) { const q = by.get(e[0]); if (q && DEFS[q.type].board && !DEFS[q.type].solder) k.add(pinPos(q, e[1]).join()); }
    return k;
  }

  const joints = proj => { const s = new Set(); for (const [id, i, j] of proj.solder || []) { s.add(id + '.' + i); if (j >= 0) s.add(id + '.' + j); } return s; };

  // кожен кінець дроту й кожна ніжка тримаються в припої окремо: w.s (1 і 2: кінці), p.l (ніжки на платі під пайку)
  function settle(proj) { // схеми без цих позначок: усе, що стоїть у припої, вважаємо припаяним
    if (proj.sv === 2) return proj; const js = joints(proj), hm = holeMap(proj.parts); proj.sv = 2;
    for (const w of proj.wires) w.s = +js.has(w.a[0] + '.' + w.a[1]) | js.has(w.b[0] + '.' + w.b[1]) << 1;
    for (const p of proj.parts) if (DEFS[p.type].plug) { const l = DEFS[p.type].pins.flatMap((_, i) => { const h = hm.get(pinPos(p, i).join()); return h && DEFS[h.p.type].solder && js.has(h.p.id + '.' + h.i) ? [i] : []; }); if (l.length) p.l = l; } return proj;
  }
  // чи є контакт: кінець дроту e (біт 1 або 2) і ніжка i деталі p в отворі h
  function contacts(proj) {
    const js = joints(proj), burn = new Set((proj.burn || []).map(b => b[0] + '.' + b[1])), old = proj.sv !== 2;
    return { js, burn, end: (w, bit, q, i) => { const k = q.id + '.' + i; return !burn.has(k) && (js.has(k) ? old || !!(w.s & bit) : !DEFS[q.type].solder); }, leg: (p, i, h) => !burn.has(p.id + '.' + i) && !burn.has(h.p.id + '.' + h.i) && (!DEFS[h.p.type].solder || js.has(h.p.id + '.' + h.i) && (old || (p.l || []).includes(i))) };
  }

  function netlist(proj) {
    const par = new Map(), f = k => { let r = k; while (par.has(r) && par.get(r) !== r) r = par.get(r); while (k !== r) { const n = par.get(k); par.set(k, r); k = n; } return r; }, u = (a, b) => { a = f(a); b = f(b); if (!par.has(a)) par.set(a, a); if (a !== b) par.set(b, a); };
    const hm = holeMap(proj.parts), key = (id, i) => id + '.' + i, by = new Map(proj.parts.map(p => [p.id, p]));
    // на платі під пайку ніжка й дріт з'єднані з п'ятачком, лише якщо там є припій
    const C = contacts(proj);
    const nk = (p, i) => { const b = DEFS[p.type].pins[i].b; return b ? p.id + ':' + b : key(p.id, i); };
    for (const p of proj.parts) if (DEFS[p.type].plug) DEFS[p.type].pins.forEach((q, i) => { const [x, z] = pinPos(p, i), h = hm.get(x + ',' + z); if (h && C.leg(p, i, h)) u(nk(h.p, h.i), nk(p, i)); });
    for (const [id, i, j] of proj.solder || []) if (j >= 0 && by.has(id)) u(key(id, i), key(id, j));
    for (const w of proj.wires) { const a = by.get(w.a[0]), b = by.get(w.b[0]); if (a && b) u(C.end(w, 1, a, w.a[1]) ? nk(a, w.a[1]) : w.id + ':a', C.end(w, 2, b, w.b[1]) ? nk(b, w.b[1]) : w.id + ':b'); }
    return { net: (p, i) => f(nk(p, i)), hm, by };
  }

  /* ---------- симулятор ---------- */
  class Sim {
    constructor(proj) { this.proj = proj; this.running = false; this.t = 0; this.warns = new Map(); this.meter = null; this.onSerial = () => { }; this.build(); }
    build() {
      const N = netlist(this.proj); this.N = N; const cnt = new Map();
      this.parts = this.proj.parts.filter(p => !DEFS[p.type].board); this.parts.forEach(p => p.s = p.s || {});
      const extra = this.meter ? this.meter.pts.map(q => N.by.get(q[0]) ? N.net(N.by.get(q[0]), q[1]) : null) : [];
      const seen = new Set();
      for (const p of this.parts) DEFS[p.type].pins.forEach((q, i) => { const k = N.net(p, i), id = p.id + (q.b || '.' + i); if (seen.has(id)) return; seen.add(id); cnt.set(k, (cnt.get(k) || 0) + 1); });
      extra.forEach(k => k && cnt.set(k, (cnt.get(k) || 0) + 1));
      const g = this.parts.find(p => DEFS[p.type].mcu), b = this.parts.find(p => DEFS[p.type].cat === 'power');
      const gk = g ? N.net(g, DEFS[g.type].pi.GND) : b ? N.net(b, 1) : null;
      const idx = new Map(); let n = 0; for (const [k, c] of cnt) if (k === gk) idx.set(k, -1); else if (c > 1) idx.set(k, n++); else idx.set(k, -2);
      this.idx = idx; this.nn = n; this.A = new Float64Array(n * n); this.b = new Float64Array(n); this.x = new Float64Array(n);
      for (const p of this.parts) p._n = DEFS[p.type].pins.map((q, i) => idx.get(N.net(p, i)));
      this.mp = extra.map(k => k ? idx.get(k) : -2);
      this.mcus = this.parts.filter(p => DEFS[p.type].mcu);
      for (const p of this.mcus) if (p.m) p.m.nn = this.pinNodes(p);
      this.c = this.ctx();
      if (this.running) this.solve(1e-3, false); else if (this.meter) { this.meter.val = null; this.solve(1e-3, false); this.readMeter(); }
    }
    pinNodes(p) { return Array.from({ length: DEFS[p.type].mc.np }, (_, i) => { const k = DEFS[p.type].pi[DEFS[p.type].mc.gpio[i]]; return k === undefined ? -2 : p._n[k]; }); }
    ctx() {
      const S = this, { A, b, x, nn: n } = S;
      const v = i => i < 0 ? 0 : x[i];
      const add = (i, j, g) => { if (i >= 0 && j >= 0) A[i * n + j] += g; };
      const c = {
        running: S.running, dt: 1e-3, v, n: (p, name) => p._n[typeof name === 'number' ? name : DEFS[p.type].pi[name]],
        R(a, d, r) { if (a === -2 || d === -2 || a === d) return; const g = 1 / r; add(a, a, g); add(d, d, g); add(a, d, -g); add(d, a, -g); },
        V(a, d, e, r) { if (a === -2 || d === -2 || a === d) return; c.R(a, d, r); if (a >= 0) b[a] += e / r; if (d >= 0) b[d] -= e / r; },
        D(p, k, a, d, vf, r) { if (a === -2 || d === -2) { p.s[k + 'i'] = 0; return; } if (p.s[k]) c.V(a, d, vf, r); else c.R(a, d, 5e8); S.chk.push(() => { const u = v(a) - v(d), i = (u - vf) / r; p.s[k + 'i'] = p.s[k] ? Math.max(0, i) : 0; return p.s[k] ? (i < -1e-9 ? () => p.s[k] = false : null) : (u > vf + 1e-9 ? () => p.s[k] = true : null); }); },
        Q(p, B, C, E) {
          if (E === -2 || B === -2) { p.s.q = 0; return; } const q = p.s.q || 0, rb = 10, bt = 150; c.R(B, E, 1e7); if (C !== -2) c.R(C, E, 1e8);
          if (q) c.V(B, E, 0.68, rb);
          if (q === 1 && C !== -2) { const gm = bt / rb; add(C, B, gm); add(C, E, -gm); add(E, B, -gm); add(E, E, gm); if (C >= 0) b[C] += gm * 0.68; if (E >= 0) b[E] -= gm * 0.68; }
          if (q === 2) c.V(C, E, 0.08, 0.6);
          S.chk.push(() => { const u = v(B) - v(E), ib = (u - 0.68) / rb, ce = v(C) - v(E); if (q === 0) return u > 0.6801 ? () => p.s.q = 1 : null; if (ib < -1e-9) return () => p.s.q = 0; if (q === 1) return C !== -2 && ce < 0.08 ? () => p.s.q = 2 : null; return (ce - 0.08) / 0.6 > bt * ib + 1e-6 ? () => p.s.q = 1 : null; });
        },
        M(p, g, d, s) { if (s === -2 || d === -2) { p.s.mo = false; return; } c.R(d, s, p.s.mo ? 0.05 : 1e8); S.chk.push(() => { const u = g === -2 ? 0 : v(g) - v(s); return p.s.mo ? (u < 1.9 ? () => p.s.mo = false : null) : (u > 2.1 ? () => p.s.mo = true : null); }); },
        warn: (p, m) => S.warn(p.id, m),
        tone(p, ps) { let f = 0; for (const q of S.mcus) if (q.m) for (let i = 0; i < q.m.mc.np; i++) { if (q.m.tone[i]) f = f || q.m.tone[i]; const tg = q.m.tog[i]; if (tg && S.t * 1e6 - tg.t < 3e4 && tg.p < 20000 && ps.some(k => c.n(p, k) === q.m.nn[i])) f = 5e5 / tg.p; } return f > 20 && f < 15000 ? f : 0; },
        servo(p, k) { const n = c.n(p, k); if (n < 0) return null; for (const q of S.mcus) if (q.m) for (let i = 0; i < q.m.mc.np; i++) if (q.m.servo[i] !== undefined && q.m.nn[i] === n) return q.m.servo[i]; return null; }
      };
      return c;
    }
    warn(id, m) { const k = id + m.replace(/[\d.,]+/g, ''); if (!this.warns.has(k)) { this.warns.set(k, { id, m }); this.onWarn && this.onWarn(id, m); } }
    solve(dt, post = true) {
      const { A, b, x, nn: n, c } = this; c.running = this.running; c.dt = dt; const mt = this.meter;
      for (let it = 0; it < 60; it++) {
        A.fill(0); b.fill(0); this.chk = [];
        for (let i = 0; i < n; i++) A[i * n + i] = 1e-9;
        for (const p of this.parts) { const d = DEFS[p.type]; if (d.stamp) d.stamp(p, c); }
        if (mt && this.mp.length === 2) { if (mt.mode === 'A') c.R(this.mp[0], this.mp[1], 0.05); else if (mt.mode === 'V') c.R(this.mp[0], this.mp[1], 1e7); else c.V(this.mp[0], this.mp[1], 1, 1e4); }
        this.lin(); let ch = false;
        for (const f of this.chk) { const g = f(); if (g) { g(); ch = true; if (it > 12) break; } }
        if (!ch) break;
      }
      this.dirty = false;
      if (post) { for (const p of this.parts) { const d = DEFS[p.type]; if (d.post) d.post(p, c); } if (mt) this.readMeter(); }
    }
    lin() {
      const { A, b, x, nn: n } = this;
      for (let i = 0; i < n; i++) {
        let m = i, mv = Math.abs(A[i * n + i]); for (let r = i + 1; r < n; r++) { const q = Math.abs(A[r * n + i]); if (q > mv) { mv = q; m = r; } }
        if (m !== i) { for (let k = i; k < n; k++) { const t = A[i * n + k]; A[i * n + k] = A[m * n + k]; A[m * n + k] = t; } const t = b[i]; b[i] = b[m]; b[m] = t; }
        const d = A[i * n + i] || 1e-12;
        for (let r = i + 1; r < n; r++) { const f = A[r * n + i] / d; if (f === 0) continue; for (let k = i + 1; k < n; k++) A[r * n + k] -= f * A[i * n + k]; b[r] -= f * b[i]; }
      }
      for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i * n + k] * x[k]; x[i] = s / (A[i * n + i] || 1e-12); }
    }
    readMeter() {
      const m = this.meter; if (this.mp.length < 2) { m.val = null; return; } if (m.mode === 'R' && this.running) { m.val = NaN; return; } const [a, d] = this.mp, u = this.c.v(a) - this.c.v(d); let r;
      if (m.mode === 'V') r = u; else if (m.mode === 'A') r = u / 0.05; else r = a === d && a >= -1 ? 0 : (1 - u) / 1e4 > 2e-8 ? Math.max(0, u / ((1 - u) / 1e4)) : Infinity;
      m.val = m.val === null || m.val === undefined || !isFinite(r) || !isFinite(m.val) ? r : m.val + (r - m.val) * 0.02;
    }
    sync() { if (this.dirty) this.solve(1e-6, false); }
    start() {
      this.warns.clear(); this.t = 0; this.errs = []; for (const p of this.parts) { p.s = { down: p.s && p.s.down, ...(DEFS[p.type].mcu ? { pw: !!+p.props.usb } : {}) }; }
      this.running = true;
      for (const p of this.mcus) {
        const mc = DEFS[p.type].mc, z = v => new Array(mc.np).fill(v); p.m = { p, mc, lc: {}, mode: z(0), out: z(0), lvl: z(0), pwm: z(-1), acc: z(0), tone: [], tend: [], servo: [], tog: [], isr: [], rx: '', nn: [], sim: this };
        p.m.nn = this.pinNodes(p);
        try { p.m.vm = new Cpp.VM(Cpp.compile(p.code || '', hostOf(p)), p.m); } catch (e) { if (!(e instanceof Cpp.CErr)) throw e; this.errs.push({ id: p.id, m: e.message, line: e.line }); }
      }
      if (this.errs.length) { this.stop(); return false; }
      this.build(); return true;
    }
    stop() { this.running = false; for (const p of this.parts) { p.m = null; p.s = { ang: p.s.ang, down: false }; } this.build(); }
    step(ms) { for (let i = 0; i < ms; i++) this.tick(); }
    tick() {
      const T = (this.t + 0.001) * 1e6;
      for (const p of this.mcus) {
        const m = p.m; if (!m || !m.vm || m.dead) continue;
        if (!p.s.pw) { m.off = true; m.tone.fill(0); continue; }
        if (m.off) { m.off = false; for (const k of ['mode', 'out', 'lvl']) m[k].fill(0); m.pwm.fill(-1); m.isr = []; m.servo = []; m.i2s = []; p.s.rgb = null; m.vm = new Cpp.VM(m.vm.p, m); m.vm.t = T; } // подали живлення: скетч стартує спочатку
        for (let i = 0; i < m.mc.np; i++) { if (m.tend[i] && T > m.tend[i]) { m.tone[i] = 0; m.tend[i] = 0; } }
        try {
          for (const q of m.isr) if (q) { const v = read(m, q.pin); if (v !== q.last) { const go = q.mode === 1 || (q.mode === 3 && v) || (q.mode === 2 && !v); q.last = v; if (go) m.vm.interrupt(q.fn); } }
          m.vm.run(T);
        } catch (e) { if (!(e instanceof Cpp.CErr)) throw e; m.dead = true; this.onSerial(p, `\n[рядок ${e.line}] ${e.message}\n`); this.warn(p.id, `Скетч зупинився, рядок ${e.line}: ${e.message}`); }
        for (const o of m.i2s || []) this.play(m, o);
        for (let i = 0; i < m.mc.np; i++) { if (m.tone[i]) { m.lvl[i] ^= 1; } else if (m.pwm[i] >= 0) { m.acc[i] += m.pwm[i]; if (m.acc[i] >= 255) { m.acc[i] -= 255; m.lvl[i] = 1; } else m.lvl[i] = 0; } else m.lvl[i] = m.out[i]; }
      }
      this.solve(1e-3); this.t += 0.001;
    }
    // звук, надісланий по I2S за цей крок: шукаємо підсилювачі на тих самих лініях і динаміки на їхніх виходах
    play(m, o) {
      if (!o.out.length) return; const L = o.out, c = this.c, N = m.nn; o.out = [];
      for (const a of this.parts) if (a.type === 'max98357' && a.s.on && N[o.bclk] >= 0 && c.n(a, 'BCLK') === N[o.bclk] && c.n(a, 'LRC') === N[o.ws] && c.n(a, 'DIN') === N[o.dout]) {
        const k = 10 ** ((a.s.gain - 9) / 20), f = new Float32Array(L.length / 2); let e = 0; for (let i = 0; i < f.length; i++) { const l = L[i * 2], r = L[i * 2 + 1], v = Math.max(-1, Math.min(1, k * (a.s.ch === 'L' ? l : a.s.ch === 'R' ? r : (l + r) / 2))); f[i] = v; e += v * v; }
        const lvl = Math.min(1, Math.sqrt(e / f.length) * 1.4); a.s.lvl = Math.max(a.s.lvl || 0, lvl); const s = this.parts.find(q => q.type === 'speaker' && c.n(q, '+') !== -2 && [[0, 1], [1, 0]].some(([x, y]) => q._n[x] === c.n(a, '+') && q._n[y] === c.n(a, '−'))); if (s) { s.s.lvl = Math.max(s.s.lvl || 0, lvl); if (this.onAudio) this.onAudio(s.id, f, o.rate); }
      }
    }
    // що чує мікрофон у мить t (секунди), від -1 до 1
    hear(p, rate) {
      const s = p.s, a = p.props.a / 100, t = s.mt = (s.mt || 0) + 1 / rate; let v = 0;
      switch (p.props.src) {
        case 'tone': s.ph = ((s.ph || 0) + p.props.f / rate) % 1; v = Math.sin(s.ph * 2 * Math.PI) * 0.5 * a; break;
        case 'noise': v = (Math.random() - 0.5) * a; break;
        case 'beat': { const k = t % 0.6; v = k < 0.12 ? (Math.random() * 2 - 1) * Math.exp(-k * 40) * a : 0; break; }
        case 'mic': { const m = this.mic; if (m) { if (m.w - m.r > m.rate * 0.3) m.r = m.w - m.rate * 0.1; if (m.r < m.w) { v = m.buf[Math.floor(m.r) % m.buf.length] * a * 2.5; m.r += m.rate / rate; } } }
      }
      v += (Math.random() - 0.5) * 0.0004; v = Math.max(-1, Math.min(1, v)); s.lvl = Math.max(s.lvl || 0, Math.abs(v)); s.used = true; return v;
    }
    edge(m, pin, val) { // фронт на виводі: для регістрів зсуву
      const n = m.nn[pin]; if (n === -2) return; const hs = this.parts.filter(p => p.type === 'hc595' && p.s.on), c = this.c;
      if (!val) return;
      const bits = hs.map(p => c.n(p, 'SHCP') === n ? this.logic(c.n(p, 'DS'), hs) : -1);
      hs.forEach((p, i) => { if (bits[i] >= 0) p.s.sr = (((p.s.sr || 0) << 1) | bits[i]) & 255; });
      hs.forEach(p => { if (c.n(p, 'STCP') === n) { p.s.lat = p.s.sr || 0; this.dirty = true; } });
    }
    logic(n, hs) { if (n === -2) return 0; for (const q of this.mcus) for (let i = 0; i < q.m.mc.np; i++) if (q.m.nn[i] === n && q.m.mode[i] === 1) return q.m.out[i]; const h = hs.find(p => this.c.n(p, 'Q7ʹ') === n); if (h) return (h.s.sr || 0) >> 7 & 1; return this.c.v(n) > 2.5 ? 1 : 0; }
    // пристрій певного типу на виводі плати
    on(m, type, pinN, mp) { const n = m.nn[mp]; if (n === undefined || n === -2) return null; return this.parts.find(p => (typeof type === 'string' ? p.type === type : type(p)) && this.c.n(p, pinN) === n && p.s.on); }
    i2c(m, type, addr) { return this.parts.find(p => p.type === type && p.s.on && this.c.n(p, 'SDA') === m.nn[m.mc.sda] && this.c.n(p, 'SCL') === m.nn[m.mc.scl] && m.nn[m.mc.sda] !== -2 && DEFS[type].i2c.includes(addr)); }
  }

  /* ---------- Arduino API ---------- */
  const read = (m, i) => { m.sim.sync(); const n = m.nn[i]; if (n === -2 || n === undefined) return m.mode[i] === 2 ? 1 : 0; if (m.mode[i] === 1 && m.pwm[i] < 0) return m.out[i]; return m.sim.c.v(n) - m.sim.c.v(m.p._n[DEFS[m.p.type].pi.GND]) > m.mc.vcc / 2 ? 1 : 0; };
  const chkPin = (vm, i) => { if (!(vm.host.mc.gpio[i])) vm.err(`Немає виводу з номером ${i}`); return i; };
  const dw = (vm, i, v) => {
    const m = vm.host; if (i === m.mc.rgbPin) { m.p.s.rgb = v ? [255, 255, 255] : null; return; } chkPin(vm, i); v = v ? 1 : 0; m.pwm[i] = -1; m.tone[i] = 0;
    if (m.mode[i] !== 1) { m.mode[i] = v ? 2 : 0; m.sim.dirty = true; return; }
    if (m.out[i] !== v) { m.out[i] = m.lvl[i] = v; m.sim.dirty = true; const g = m.tog[i]; m.tog[i] = { t: vm.t, p: g ? vm.t - g.t : 1e9 }; m.sim.edge(m, i, v); }
  };
  const B = (r, min, max, f) => ({ r, min, max, f });
  const prn = (vm, a, t) => a.length ? Cpp.toStr(t[0], a[0], a[1]) : '';
  const maxT = t => t.includes('F') ? 'F' : t.includes('M') ? 'M' : t.includes('L') ? 'L' : t.includes('U') ? 'U' : 'I';
  const fmt = (f, a) => { let i = 0; return f.replace(/%([-0+ ]*)(\d*)(?:\.(\d+))?l*([duixXcsf%])/g, (_, fl, w, pr, c) => { if (c === '%') return '%'; let v = a[i++]; if (v === undefined) v = 0; let s = c === 's' ? (Array.isArray(v) ? Cpp.chars(v) : String(v)) : c === 'c' ? String.fromCharCode(v) : c === 'f' ? (+v).toFixed(pr === undefined ? 6 : +pr) : c === 'x' ? (v >>> 0).toString(16) : c === 'X' ? (v >>> 0).toString(16).toUpperCase() : String(Math.trunc(v)); if (fl.includes('-')) return s.padEnd(+w || 0); return s.padStart(+w || 0, fl.includes('0') && c !== 's' ? '0' : ' '); }); };
  const mathF = f => B('F', 1, 2, (vm, a) => { vm.t += 20; return Math.fround(f(...a)); });
  const builtins = {
    pinMode: B('V', 2, 2, (vm, [i, md]) => { const m = vm.host; if (i === m.mc.rgbPin) return; chkPin(vm, i); if (md === 1 && i >= m.mc.inOnly) vm.err(`Вивід ${i} в ESP32 працює лише як вхід`); m.mode[i] = md; m.pwm[i] = -1; m.lvl[i] = m.out[i]; m.sim.dirty = true; }),
    digitalWrite: B('V', 2, 2, (vm, [i, v]) => { vm.t += 3; dw(vm, i, v); }),
    digitalRead: B('I', 1, 1, (vm, [i]) => { vm.t += 3; return read(vm.host, chkPin(vm, i)); }),
    analogRead: B('I', 1, 1, (vm, [i]) => { vm.t += 104; const m = vm.host, [top, ref] = m.mc.adc; if (m.mc === AVR && i < 8) i += 14; if (m.mc === E82 && i === 0) i = 17; if (!m.mc.ain(i)) vm.err(`Вивід ${i} не вміє вимірювати напругу: у цієї плати analogRead працює на інших виводах`); m.sim.sync(); const n = m.nn[i]; if (n === -2 || n === undefined) return Math.floor(top * (0.25 + Math.random() * 0.2)); return Math.max(0, Math.min(top, Math.round((m.sim.c.v(n) - m.sim.c.v(m.p._n[DEFS[m.p.type].pi.GND])) / ref * top))); }),
    analogWrite: B('V', 2, 2, (vm, [i, v]) => { const m = vm.host; chkPin(vm, i); v = Math.max(0, Math.min(255, v)); m.mode[i] = 1; m.tone[i] = 0; if (v === 0 || v === 255 || !m.mc.pwm(i)) { dw(vm, i, v > 127); if (v % 255 && !m.np) { m.np = 1; m.sim.warn(m.p.id, `Вивід ${pinName(m.p, i)} не вміє ШІМ. analogWrite працює на 3, 5, 6, 9, 10, 11`); } } else m.pwm[i] = v; }),
    delay: B('V', 1, 1, (vm, [n]) => { vm.t += Math.max(0, n) * 1000; }), delayMicroseconds: B('V', 1, 1, (vm, [n]) => { vm.t += n; }),
    millis: B('M', 0, 0, vm => Math.floor(vm.t / 1000)), micros: B('M', 0, 0, vm => Math.floor(vm.t)),
    tone: B('V', 2, 3, (vm, [i, f, d]) => { const m = vm.host; chkPin(vm, i); m.mode[i] = 1; m.pwm[i] = -1; m.tone[i] = f; m.tend[i] = d ? vm.t + d * 1000 : 0; }),
    noTone: B('V', 1, 1, (vm, [i]) => { const m = vm.host; m.tone[i] = 0; m.tend[i] = 0; m.out[i] = m.lvl[i] = 0; m.sim.dirty = true; }),
    pulseIn: B('M', 2, 3, (vm, [i, , to]) => { const m = vm.host, s = m.sim.on(m, 'sonar', 'ECHO', chkPin(vm, i)); if (!s || !m.sim.logicDriven(m, s)) { vm.t += to || 1e6; return 0; } const us = Math.round(s.props.d * 58.3 + Math.random() * 6 - 3); if (to && us > to) { vm.t += to; return 0; } vm.t += us + 450; return us; }),
    shiftOut: B('V', 4, 4, (vm, [d, c, o, v]) => { for (let k = 0; k < 8; k++) { dw(vm, d, o ? (v >> (7 - k)) & 1 : (v >> k) & 1); dw(vm, c, 1); dw(vm, c, 0); vm.t += 8; } }),
    attachInterrupt: B('V', 3, 3, (vm, [i, f, md]) => { const m = vm.host, pin = m.mc === AVR ? i + 2 : chkPin(vm, i); m.isr[i] = { pin, fn: f, mode: md, last: read(m, pin) }; }), detachInterrupt: B('V', 1, 1, (vm, [i]) => { vm.host.isr[i] = null; }),
    digitalPinToInterrupt: B('I', 1, 1, (vm, [p]) => { if (vm.host.mc !== AVR) return p; if (p !== 2 && p !== 3) vm.err('Переривання є лише на виводах 2 і 3'); return p - 2; }), noInterrupts: B('V', 0, 0, () => 0), interrupts: B('V', 0, 0, () => 0),
    map: B('L', 5, 5, (vm, [x, a, b, c, d]) => { vm.t += 10; [x, a, b, c, d] = [x, a, b, c, d].map(Math.trunc); return b === a ? c : Math.trunc((x - a) * (d - c) / (b - a)) + c | 0; }),
    constrain: B(maxT, 3, 3, (vm, [x, a, b]) => Math.min(b, Math.max(a, x))), min: B(maxT, 2, 2, (vm, [a, b]) => Math.min(a, b)), max: B(maxT, 2, 2, (vm, [a, b]) => Math.max(a, b)), abs: B(maxT, 1, 1, (vm, [a]) => Math.abs(a)),
    round: B('L', 1, 1, (vm, [a]) => Math.sign(a) * Math.round(Math.abs(a))), sq: B(maxT, 1, 1, (vm, [a]) => a * a),
    sin: mathF(Math.sin), cos: mathF(Math.cos), tan: mathF(Math.tan), atan: mathF(Math.atan), atan2: mathF(Math.atan2), sqrt: mathF(Math.sqrt), pow: mathF(Math.pow), exp: mathF(Math.exp), log: mathF(Math.log), log10: mathF(Math.log10), fabs: mathF(Math.abs), floor: mathF(Math.floor), ceil: mathF(Math.ceil), fmod: mathF((a, b) => a % b), radians: mathF(a => a * Math.PI / 180), degrees: mathF(a => a * 180 / Math.PI),
    random: B('L', 1, 2, (vm, [a, b]) => b === undefined ? (a > 0 ? Math.floor(Math.random() * a) : 0) : b > a ? a + Math.floor(Math.random() * (b - a)) : a), randomSeed: B('V', 1, 1, () => 0),
    String: B('S', 0, 2, prn), F: B('S', 1, 1, (vm, [a]) => a), isnan: B('B', 1, 1, (vm, [a]) => isNaN(a) ? 1 : 0),
    bitRead: B('B', 2, 2, (vm, [v, b]) => (v >> b) & 1), bit: B('L', 1, 1, (vm, [b]) => 1 << b), highByte: B('Y', 1, 1, (vm, [v]) => v >> 8 & 255), lowByte: B('Y', 1, 1, (vm, [v]) => v & 255),
    isDigit: B('B', 1, 1, (vm, [c]) => c > 47 && c < 58), toupper: B('C', 1, 1, (vm, [c]) => String.fromCharCode(c).toUpperCase().charCodeAt(0)), atoi: B('I', 1, 1, (vm, [s]) => parseInt(Array.isArray(s) ? Cpp.chars(s) : s, 10) | 0), strlen: B('U', 1, 1, (vm, [s]) => (Array.isArray(s) ? Cpp.chars(s) : s).length),
    sprintf: B('I', 2, 12, (vm, [b, f, ...a]) => { if (!Array.isArray(b)) vm.err('sprintf пише в масив char'); const s = fmt(f, a); if (s.length >= b.length) vm.err(`Текст «${s}» не вміщається в масив на ${b.length} символів`); for (let i = 0; i <= s.length; i++) b[i] = s.charCodeAt(i) || 0; return s.length; }),
    snprintf: B('I', 3, 13, (vm, [b, n, f, ...a]) => { const s = fmt(f, a).slice(0, n - 1); for (let i = 0; i <= s.length; i++) b[i] = s.charCodeAt(i) || 0; return s.length; }),
    dtostrf: B('S', 4, 4, (vm, [v, w, p, b]) => { const s = (+v).toFixed(p).padStart(w); for (let i = 0; i <= s.length && i < b.length; i++) b[i] = s.charCodeAt(i) || 0; return s; })
  };
  Sim.prototype.logicDriven = function (m, s) { const n = this.c.n(s, 'TRIG'); return m.nn.some((q, i) => q === n && q !== -2 && m.mode[i] === 1); };
  const V = ['V', () => 0], ser = (nl) => ['U', (vm, o, a, t) => { const s = prn(vm, a, t) + (nl ? '\n' : ''); vm.t += 4 * s.length; vm.host.sim.onSerial(vm.host.p, s); return s.length; }];
  const lcd = (vm, o) => { const p = vm.host.sim.i2c(vm.host, 'lcd', o.addr); if (p && p.s.lcd !== o.st) p.s.lcd = o.st; vm.t += 60; return o.st; };
  const lcdPut = (o, s) => { for (const ch of s) { if (o.st.y < 2 && o.st.x < 16 && o.st.x >= 0) o.st.rows[o.st.y][o.st.x] = ch; o.st.x++; } o.st.v++; };
  const oled = (vm, o) => vm.host.sim.i2c(vm.host, 'oled', o.addr);
  const od = (f, r = 'V') => [r, (vm, o, a, t) => { vm.t += 20; return f(o, a, t, vm); }];
  const OW = (o, s) => { for (const ch of s) { if (ch === '\n') { o.cx = 0; o.cy += 8 * o.sz; continue; } if (o.cx + 6 * o.sz > 128) { o.cx = 0; o.cy += 8 * o.sz; } o.ops.push(['t', o.cx, o.cy, o.sz, ch, o.col]); o.cx += 6 * o.sz; } if (o.ops.length > 3000) o.ops.splice(0, 1000); };
  // ланцюжок адресних світлодіодів: від виводу плати до DIN, далі з DOUT у DIN наступного; резистор у лінії даних не заважає
  const neo = (vm, o) => {
    const S = vm.host.sim, c = S.c, r = [], seen = new Set(); let n = vm.host.nn[o.pin];
    while (n !== undefined && n !== -2) { const ns = [n]; S.parts.forEach(p => { if (p.type === 'res' && +p.props.r <= 1000) { const [a, b] = p._n; if (a === n) ns.push(b); if (b === n) ns.push(a); } }); const p = S.parts.find(q => DEFS[q.type].neo && q.s.on && !seen.has(q) && ns.includes(c.n(q, 'DIN'))); if (!p) break; seen.add(p); r.push(p); n = c.n(p, 'DOUT'); }
    return r;
  };
  const classes = {
    Serial: { m: { begin: V, end: V, flush: V, setTimeout: V, print: ser(0), println: ser(1), write: ['U', (vm, o, a, t) => { vm.host.sim.onSerial(vm.host.p, typeof a[0] === 'number' ? String.fromCharCode(a[0]) : a[0]); return 1; }], printf: ['U', (vm, o, a) => { vm.host.sim.onSerial(vm.host.p, fmt(a[0], a.slice(1))); return 1; }],
      available: ['I', vm => vm.host.rx.length], peek: ['I', vm => vm.host.rx.length ? vm.host.rx.charCodeAt(0) : -1], read: ['I', vm => { const m = vm.host; if (!m.rx) return -1; const c = m.rx.charCodeAt(0); m.rx = m.rx.slice(1); return c; }],
      readString: ['S', vm => { const s = vm.host.rx; vm.host.rx = ''; vm.t += 1e5; return s; }], readStringUntil: ['S', (vm, o, a) => { const m = vm.host, i = m.rx.indexOf(String.fromCharCode(a[0])), s = i < 0 ? m.rx : m.rx.slice(0, i); m.rx = i < 0 ? '' : m.rx.slice(i + 1); return s; }],
      parseInt: ['L', vm => { const m = vm.host, r = /-?\d+/.exec(m.rx); m.rx = r ? m.rx.slice(r.index + r[0].length) : ''; return r ? +r[0] : 0; }], parseFloat: ['F', vm => { const m = vm.host, r = /-?\d*\.?\d+/.exec(m.rx); m.rx = r ? m.rx.slice(r.index + r[0].length) : ''; return r ? +r[0] : 0; }] } },
    Wire: { m: { begin: V, setClock: V } },
    Servo: { make: () => ({ pin: -1, a: 90 }), m: { attach: ['Y', (vm, o, a) => { o.pin = chkPin(vm, a[0]); vm.host.mode[o.pin] = 1; vm.host.pwm[o.pin] = 20; vm.host.servo[o.pin] = o.a; return 1; }], detach: ['V', (vm, o) => { delete vm.host.servo[o.pin]; vm.host.pwm[o.pin] = -1; o.pin = -1; }], write: ['V', (vm, o, a) => { o.a = Math.max(0, Math.min(180, a[0] >= 544 ? (a[0] - 544) * 180 / 1856 : a[0])); if (o.pin >= 0) vm.host.servo[o.pin] = o.a; }], writeMicroseconds: ['V', (vm, o, a) => { o.a = Math.max(0, Math.min(180, (a[0] - 544) * 180 / 1856)); if (o.pin >= 0) vm.host.servo[o.pin] = o.a; }], read: ['I', (vm, o) => Math.round(o.a)], attached: ['B', (vm, o) => o.pin >= 0] } },
    LiquidCrystal_I2C: { make: (vm, a) => ({ addr: a[0], st: { rows: [Array(16).fill(' '), Array(16).fill(' ')], x: 0, y: 0, bl: 0, on: 1, v: 1 } }), m: (() => { const cl = o => { o.st.rows = [Array(16).fill(' '), Array(16).fill(' ')]; o.st.x = o.st.y = 0; o.st.v++; }, w = f => ['V', (vm, o, a, t) => { lcd(vm, o); return f(o, a, t, vm) && 0; }];
      return { init: w(cl), begin: w(cl), clear: w((o, a, t, vm) => { cl(o); vm.t += 1600; }), home: w(o => { o.st.x = o.st.y = 0; }), backlight: w(o => { o.st.bl = 1; o.st.v++; }), noBacklight: w(o => { o.st.bl = 0; o.st.v++; }), setCursor: w((o, a) => { o.st.x = a[0]; o.st.y = a[1]; }), print: w((o, a, t, vm) => lcdPut(o, prn(vm, a, t))), write: w((o, a) => lcdPut(o, typeof a[0] === 'number' ? (a[0] < 8 ? '■' : String.fromCharCode(a[0])) : a[0])), createChar: V, cursor: V, noCursor: V, blink: V, noBlink: V, display: w(o => { o.st.on = 1; o.st.v++; }), noDisplay: w(o => { o.st.on = 0; o.st.v++; }) }; })() },
    Adafruit_SSD1306: { make: () => ({ ops: [], cx: 0, cy: 0, sz: 1, col: 1, addr: 0 }), m: { begin: ['B', (vm, o, a) => { o.addr = a[1] === undefined ? 0x3c : a[1]; vm.t += 5000; const p = oled(vm, o); if (p) { p.s.ol = { ops: [], v: 1 }; return 1; } return 0; }], clearDisplay: od(o => { o.ops = []; }), display: ['V', (vm, o) => { vm.t += 25000; const p = oled(vm, o); if (p) p.s.ol = { ops: o.ops.slice(), v: ((p.s.ol && p.s.ol.v) || 0) + 1 }; }], setTextSize: od((o, a) => { o.sz = Math.max(1, a[0]); }), setTextColor: od((o, a) => { o.col = a[0]; }), setCursor: od((o, a) => { o.cx = a[0]; o.cy = a[1]; }), print: od((o, a, t, vm) => OW(o, prn(vm, a, t))), println: od((o, a, t, vm) => OW(o, prn(vm, a, t) + '\n')), setRotation: V, cp437: V,
      drawPixel: od((o, a) => { o.ops.push(['r', a[0], a[1], 1, 1, a[2]]); }), drawLine: od((o, a) => { o.ops.push(['l', ...a]); }), drawRect: od((o, a) => { o.ops.push(['s', ...a]); }), fillRect: od((o, a) => { o.ops.push(['r', ...a]); }), drawCircle: od((o, a) => { o.ops.push(['c', ...a]); }), fillCircle: od((o, a) => { o.ops.push(['f', ...a]); }), drawFastHLine: od((o, a) => { o.ops.push(['r', a[0], a[1], a[2], 1, a[3]]); }), drawFastVLine: od((o, a) => { o.ops.push(['r', a[0], a[1], 1, a[2], a[3]]); }), width: od(() => 128, 'I'), height: od(() => 64, 'I') } },
    Adafruit_NeoPixel: { make: (vm, a) => ({ n: a[0], pin: a[1], px: Array(a[0]).fill(0), br: 255 }), m: { begin: V, show: ['V', (vm, o) => { vm.t += 30 * o.n; if (o.pin === vm.host.mc.rgb && o.n) { const c = o.px[0]; vm.host.p.s.rgb = [c >> 16 & 255, c >> 8 & 255, c & 255].map(q => q * o.br / 255); } let at = 0; for (const p of neo(vm, o)) { const k = DEFS[p.type].neo, px = o.px.slice(at, at + k).map(c => [c >> 16 & 255, c >> 8 & 255, c & 255].map(q => q * o.br / 255)); p.s.px = px.concat((p.s.px || []).slice(px.length)); at += k; } }], clear: ['V', (vm, o) => { o.px.fill(0); }], setBrightness: ['V', (vm, o, a) => { o.br = a[0]; }], numPixels: ['U', (vm, o) => o.n], fill: ['V', (vm, o, a) => { o.px.fill(a[0] || 0); }],
      setPixelColor: ['V', (vm, o, a) => { if (a[0] >= 0 && a[0] < o.n) o.px[a[0]] = a.length > 3 ? (a[1] << 16 | a[2] << 8 | a[3]) : a[1]; }], Color: ['M', (vm, o, a) => (a[0] << 16 | a[1] << 8 | a[2]) >>> 0], gamma32: ['M', (vm, o, a) => a[0]],
      ColorHSV: ['M', (vm, o, a) => { const h = (((a[0] % 65536) + 65536) % 65536) / 65536 * 6, s = (a[1] === undefined ? 255 : a[1]) / 255, v = a[2] === undefined ? 255 : a[2], f = k => { const q = (k + h) % 6; return Math.round(v * (1 - s * Math.max(0, Math.min(q, 4 - q, 1)))); }; return (f(5) << 16 | f(3) << 8 | f(1)) >>> 0; }] } },
    DHT: { make: (vm, a) => ({ pin: a[0] }), m: (() => { const g = (vm, o) => { vm.t += 4000; return vm.host.sim.on(vm.host, 'dht', 'OUT', o.pin); }; return { begin: V, readTemperature: ['F', (vm, o) => { const p = g(vm, o); return p ? p.props.t : NaN; }], readHumidity: ['F', (vm, o) => { const p = g(vm, o); return p ? p.props.h : NaN; }] }; })() }
  };
  const lw = (vm, k, d) => { const m = vm.host, c = m.lc[k]; if (!c || c.pin === undefined) return; m.mode[c.pin] = 1; m.tone[c.pin] = 0; m.pwm[c.pin] = Math.max(0, Math.min(255, d * 255 / ((1 << c.res) - 1))); };
  // один піксель одразу на вивід: rgbLedWrite у ядрі 3.x, neopixelWrite у 2.x
  const rgbw = B('V', 4, 4, (vm, [i, r, g, b]) => { const m = vm.host, c = [r, g, b].map(q => Math.max(0, Math.min(255, q))); vm.t += 60; if (i === m.mc.rgbPin) i = m.mc.rgb; chkPin(vm, i); if (i === m.mc.rgb) m.p.s.rgb = c; const p = neo(vm, { pin: i })[0]; if (p) p.s.px = [c, ...(p.s.px || []).slice(1)]; });
  const ESPB = { rgbLedWrite: rgbw, neopixelWrite: rgbw, ledcAttach: B('B', 3, 3, (vm, [p, f, r]) => { vm.host.lc[chkPin(vm, p)] = { pin: p, res: r }; return 1; }), ledcSetup: B('V', 3, 3, (vm, [ch, f, r]) => { vm.host.lc[ch] = { res: r }; }), ledcAttachPin: B('V', 2, 2, (vm, [p, ch]) => { chkPin(vm, p); (vm.host.lc[ch] = vm.host.lc[ch] || { res: 8 }).pin = p; }), ledcWrite: B('V', 2, 2, (vm, [k, d]) => lw(vm, k, d)), yield: B('V', 0, 0, () => 0) };
  // Wi-Fi лише імітується: «підключення» триває півтори секунди, у мережу нічого не йде
  classes.WiFi = { m: { mode: V, begin: ['I', vm => { vm.host.wf = vm.t + 1.5e6; return 0; }], status: ['I', vm => vm.host.wf && vm.t > vm.host.wf ? 3 : 6], localIP: ['S', vm => vm.host.wf && vm.t > vm.host.wf ? '192.168.1.42' : '0.0.0.0'], RSSI: ['L', () => -52 - Math.floor(Math.random() * 8)], disconnect: ['V', vm => { vm.host.wf = 0; }], macAddress: ['S', () => '24:6F:28:A1:B2:C3'] } };
  /* I2S, як у ядрі ESP32 3.x (ESP_I2S.h). Байти складаються в кадри, а час рахується за частотою дискретизації. */
  const SZ = { aB: 1, aC: 1, aY: 1, aI: 2, aU: 2, aL: 4, aM: 4, aF: 4, S: 1 };
  const push = (vm, o, byte) => {
    o.acc[o.na++] = byte; const w = o.bits / 8; if (o.na < w * o.slots) return; o.na = 0; const v = [];
    for (let s = 0; s < o.slots; s++) { let q = 0; for (let i = 0; i < 4; i++) q |= (i >= 4 - w ? o.acc[s * w + i - (4 - w)] : 0) << (8 * i); v.push(q / 2147483648); }
    o.out.push(v[0], o.slots > 1 ? v[1] : v[0]); if (o.out.length > 65536) o.out.splice(0, 32768); o.tx = Math.max(o.tx, vm.t) + 1e6 / o.rate; if (o.tx - vm.t > 45000) vm.t = o.tx - 45000; // буфер DMA повний: write чекає
  };
  const pull = (vm, o) => {
    if (!o.rq.length) {
      const m = vm.host, S = m.sim, N = m.nn, mic = o.din < 0 ? null : S.parts.filter(p => p.type === 'inmp441' && p.s.on && N[o.bclk] >= 0 && S.c.n(p, 'SCK') === N[o.bclk] && S.c.n(p, 'WS') === N[o.ws] && S.c.n(p, 'SD') === N[o.din]);
      if (mic && mic.length && o.bits < 32) S.warn(mic[0].id, 'INMP441 віддає 24 біти в 32-бітному слоті: у begin() поставте I2S_DATA_BIT_WIDTH_32BIT');
      const v = { L: 0, R: 0 }; if (mic) for (const p of mic) v[p.s.ch] = S.hear(p, o.rate); if (mic && mic.length && o.slots === 1 && mic.every(p => p.s.ch === 'R')) S.warn(mic[0].id, 'L/R підключено до VDD, тож мікрофон говорить у правому каналі, а моно читає лівий. З’єднайте L/R з GND');
      const w = o.bits / 8; for (const x of o.slots > 1 ? [v.L, v.R] : [v.L]) { const q = Math.round(x * 8388607) << 8; for (let i = 4 - w; i < 4; i++) o.rq.push(q >> (8 * i) & 255); }
      o.rx = Math.max(o.rx, vm.t - 90000) + 1e6 / o.rate; if (o.rx > vm.t) vm.t = o.rx;
    }
    return o.rq.shift();
  };
  const I2S = { make: () => ({ bclk: -1, ws: -1, dout: -1, din: -1, on: false }), m: {
    setPins: ['V', (vm, o, a) => { [o.bclk, o.ws, o.dout] = a; o.din = a[3] ?? -1; [o.bclk, o.ws].forEach(i => chkPin(vm, i)); for (const i of [o.dout, o.din]) if (i >= 0) chkPin(vm, i); }],
    begin: ['B', (vm, o, a) => { if (o.bclk < 0) vm.err('Спершу викличте setPins(BCLK, WS, DOUT, DIN)'); const [, rate, bits, slots] = a; if (!(rate >= 4000 && rate <= 96000) || ![16, 24, 32].includes(bits)) return 0; const m = vm.host; Object.assign(o, { rate, bits, slots: slots === 2 ? 2 : 1, acc: [], na: 0, out: [], rq: [], tx: vm.t, rx: vm.t, on: true }); for (const i of [o.bclk, o.ws]) { m.mode[i] = 1; m.pwm[i] = 127; } if (o.dout >= 0) m.mode[o.dout] = 1; m.i2s = [...(m.i2s || []).filter(q => q !== o), o]; return 1; }],
    end: ['V', (vm, o) => { o.on = false; vm.host.i2s = (vm.host.i2s || []).filter(q => q !== o); }], available: ['I', (vm, o) => o.on ? 512 : 0],
    write: ['U', (vm, o, a, t) => { if (!o.on) return 0; vm.t += 0.4; const [d, n] = a; if (Array.isArray(d)) { const z = SZ[t[0]] || 1, k = Math.min(d.length, Math.floor((n ?? d.length * z) / z)); for (let i = 0; i < k; i++) for (let b = 0; b < z; b++) push(vm, o, d[i] >> (8 * b) & 255); return k * z; } if (n === undefined) { push(vm, o, d & 255); return 1; } for (let b = 0; b < n && b < 4; b++) push(vm, o, d >> (8 * b) & 255); return n; }],
    read: ['I', (vm, o) => { vm.t += 0.4; return o.on ? pull(vm, o) : -1; }],
    readBytes: ['U', (vm, o, [d, n], t) => { if (!o.on) return 0; if (!Array.isArray(d)) vm.err('readBytes читає в масив'); const z = SZ[t[0]] || 1, k = Math.min(d.length, Math.floor(n / z)), ty = t[0] === 'S' ? 'C' : t[0][1]; for (let i = 0; i < k; i++) { let q = 0; for (let b = 0; b < z; b++) q |= pull(vm, o) << (8 * b); d[i] = Cpp.wrap(ty, q); } return k * z; }]
  } };
  const consts = { HIGH: ['I', 1], LOW: ['I', 0], INPUT: ['I', 0], OUTPUT: ['I', 1], INPUT_PULLUP: ['I', 2], LED_BUILTIN: ['I', 13], true: ['B', 1], false: ['B', 0], PI: ['F', Math.PI], TWO_PI: ['F', Math.PI * 2], DEC: ['I', 10], HEX: ['I', 16], OCT: ['I', 8], BIN: ['I', 2], SDA: ['I', 18], SCL: ['I', 19], MSBFIRST: ['I', 1], LSBFIRST: ['I', 0], CHANGE: ['I', 1], FALLING: ['I', 2], RISING: ['I', 3], NEO_GRB: ['I', 0], NEO_KHZ800: ['I', 0], NEO_RGB: ['I', 0], DHT11: ['I', 11], DHT22: ['I', 22], WHITE: ['I', 1], BLACK: ['I', 0], SSD1306_WHITE: ['I', 1], SSD1306_BLACK: ['I', 0], SSD1306_SWITCHCAPVCC: ['I', 2], NULL: ['I', 0] };
  for (let i = 0; i < 8; i++) consts['A' + i] = ['I', 14 + i];
  const HOST = { classes, builtins, consts, objects: { Serial: { cls: 'Serial' }, Wire: { cls: 'Wire' } } };

  const HOSTS = new Map(), hostOf = p => {
    const mc = DEFS[p.type].mc; if (HOSTS.has(mc)) return HOSTS.get(mc);
    const k = { ...consts, LED_BUILTIN: ['I', mc.led], SDA: ['I', mc.sda], SCL: ['I', mc.scl], WL_CONNECTED: ['I', 3], WL_DISCONNECTED: ['I', 6], WIFI_STA: ['I', 1] };
    if (mc !== AVR) for (let i = 0; i < 8; i++) delete k['A' + i];
    if (mc === E82) { k.A0 = ['I', 17]; for (const i in mc.gpio) if (/^D\d/.test(mc.gpio[i])) k[mc.gpio[i]] = ['I', +i]; }
    if (mc === E32) Object.assign(k, { A0: ['I', 36], A3: ['I', 39], A4: ['I', 32], A5: ['I', 33], A6: ['I', 34], A7: ['I', 35] });
    if (mc === ES3) { Object.assign(k, { LED_BUILTIN: ['I', mc.rgbPin], RGB_BUILTIN: ['I', mc.rgbPin] }); for (let i = 0; i < 10; i++) k['A' + i] = ['I', i + 1]; }
    if (mc === E32 || mc === ES3) Object.assign(k, { I2S_MODE_STD: ['I', 0], I2S_DATA_BIT_WIDTH_16BIT: ['I', 16], I2S_DATA_BIT_WIDTH_24BIT: ['I', 24], I2S_DATA_BIT_WIDTH_32BIT: ['I', 32], I2S_SLOT_MODE_MONO: ['I', 1], I2S_SLOT_MODE_STEREO: ['I', 2], I2S_STD_SLOT_LEFT: ['I', 1], I2S_STD_SLOT_RIGHT: ['I', 2], I2S_STD_SLOT_BOTH: ['I', 3] });
    const h = mc === AVR ? HOST : { ...HOST, consts: k, w32: true, builtins: { ...builtins, ...ESPB }, objects: { ...HOST.objects, WiFi: { cls: 'WiFi' } } };
    if (mc === E32 || mc === ES3) h.classes = { ...h.classes, I2SClass: I2S };
    HOSTS.set(mc, h); return h;
  };

  /* ---------- перевірка схеми ---------- */
  function check(proj, sim) {
    const r = [], N = netlist(proj), parts = proj.parts.filter(p => !DEFS[p.type].board), nets = new Map();
    const add = (p, m) => r.push({ id: p && p.id, m });
    parts.forEach(p => DEFS[p.type].pins.forEach((q, i) => { const k = N.net(p, i); if (!nets.has(k)) nets.set(k, []); nets.get(k).push({ p, n: q.n, b: q.b }); }));
    const at = (p, n) => nets.get(N.net(p, DEFS[p.type].pi[n])), lone = (p, n) => !at(p, n).some(q => q.p !== p);
    if (!parts.length) return [{ m: 'Стіл порожній. Візьміть деталь або відкрийте готову схему з бібліотеки' }];
    const gs0 = new Set(parts.filter(p => DEFS[p.type].mcu).map(p => N.net(p, DEFS[p.type].pi.GND)));
    const src = parts.filter(p => DEFS[p.type].mcu || DEFS[p.type].cat === 'power');
    if (!src.length) add(null, 'Немає джерела живлення: додайте Arduino або батарейку');
    const C = contacts(proj); for (const [id, i] of proj.burn || []) { const q = N.by.get(id); if (q) add(q, `Вивід ${DEFS[q.type].pins[i].n} перегріто паяльником: контакту немає. Оберіть деталь і замініть її`); }
    for (const w of proj.wires) for (const [e, bit] of [[w.a, 1], [w.b, 2]]) { const q = N.by.get(e[0]); if (q && !C.burn.has(q.id + '.' + e[1]) && !C.end(w, bit, q, e[1])) add(q, `Дріт ${DEFS[q.type].solder ? 'в отворі' : 'на виводі'} ${DEFS[q.type].pins[e[1]].n} не припаяно`); }
    for (const p of parts) {
      const d = DEFS[p.type], P = d.pi;
      if (d.plug) { const dry = d.pins.filter((q, i) => { const h = N.hm.get(pinPos(p, i).join()); return h && DEFS[h.p.type].solder && !C.burn.has(p.id + '.' + i) && !C.leg(p, i, h); }).map(q => q.n); if (dry.length) add(p, `Не припаяно ніжки: ${dry.join(', ')}`); }
      if (d.mcu && N.net(p, P['5V']) === N.net(p, P.GND)) add(p, '5V і GND з’єднані напряму: це коротке замикання');
      if (d.cat === 'power') { if (N.net(p, 0) === N.net(p, 1)) add(p, 'Плюс і мінус батареї з’єднані напряму'); else if (lone(p, '+') !== lone(p, '−')) add(p, 'Підключено лише один вивід батареї, коло не замкнене'); }
      if (['led', 'res', 'diode', 'cap', 'ccap', 'speaker', 'ldr', 'ntc', 'buzzer'].includes(p.type)) {
        const [a, b] = d.pins.map(q => q.n);
        if (N.net(p, 0) === N.net(p, 1)) add(p, 'Обидві ніжки в одному ряду макетки: деталь закорочена сама на себе');
        else if (lone(p, a) || lone(p, b)) add(p, `Ніжка «${lone(p, a) ? a : b}» ні до чого не підключена`);
      }
      if (p.type === 'led' && !lone(p, '+') && !lone(p, '−') && N.net(p, 0) !== N.net(p, 1)) {
        const ends = [N.net(p, 0), N.net(p, 1)], near = [...at(p, '+'), ...at(p, '−')].filter(q => ['res', 'ldr', 'pot', 'ntc'].includes(q.p.type)), side = q => DEFS[q.p.type].pins.every((_, i) => ends.includes(N.net(q.p, i)));
        if (!near.some(q => !side(q))) add(p, near.length ? 'Резистор стоїть паралельно світлодіоду й не захищає його. Треба послідовно: плюс, резистор, світлодіод, мінус' : 'Немає резистора послідовно зі світлодіодом');
      }
      for (const n of ['GND', 'VCC', d.mcu ? '' : '5V']) if (n in P && !d.mcu && !d.need && lone(p, n)) add(p, `Не підключено ${n}`);
      for (const n of ['SDA', 'SCL', 'SIG', 'DIN', 'OUT', 'TRIG', 'ECHO', 'IN']) if (n in P && !d.mcu && !d.need && p.type !== 'ne555' && lone(p, n)) add(p, `Сигнальний вивід ${n} ні до чого не підключений`);
      for (const n of d.need || []) if (lone(p, n)) add(p, `Не підключено ${n}`);
      if (p.type === 'max98357' && gs0.has(N.net(p, P['−']))) add(p, 'Мінус динаміка з’єднано з GND. Вихід MAX98357A мостовий: обидва дроти динаміка йдуть лише до підсилювача');
      if (d.mcu && !+p.props.usb && lone(p, '5V') && !('VIN' in P && !lone(p, 'VIN'))) add(p, 'USB-кабель від’єднано, а іншого живлення плата не має. Під’єднайте кабель або батарейку до VIN');
      if (d.mcu) try { Cpp.compile(p.code || '', hostOf(p)); } catch (e) { add(p, `Скетч, рядок ${e.line}: ${e.message}`); }
    }
    const gs = src.filter(p => 'GND' in DEFS[p.type].pi), bs = src.filter(p => DEFS[p.type].cat === 'power');
    if (gs.length && bs.length) bs.forEach(b => { if (!lone(b, '−') && N.net(b, 1) !== N.net(gs[0], DEFS[gs[0].type].pi.GND)) add(b, 'Мінус батареї не з’єднано з GND плати: сигнал не матиме спільної землі'); });
    if (sim) for (const w of sim.warns.values()) r.push(w);
    return r;
  }
  G.Bench = { bands, realR, fmtC, DEFS, CATS, Sim, HOST, hostOf, rot, pinPos, holeMap, busyHoles, plugged, netlist, joints, settle, contacts, check, fmtR, pinName };
})(typeof window !== 'undefined' ? window : globalThis);
