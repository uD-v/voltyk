// Компілятор підмножини Arduino C++ у байткод і віртуальна машина.
// Типи: V void, B bool, C char, Y byte, I int16, U uint16, L int32, M uint32, F float, S String, fn, назви класів і структур.
(function (G) {
  'use strict';
  class CErr extends Error { constructor(m, l) { super(m); this.line = l; } }
  const RANK = { B: 0, C: 0, Y: 0, I: 1, U: 2, L: 3, M: 4, F: 5 };
  const isNum = t => t.b in RANK && !t.d;
  const T = (b, d) => ({ b, d });
  const wrap = (t, v) => {
    switch (t) {
      case 'B': return v ? 1 : 0;
      case 'C': return (v << 24) >> 24;
      case 'Y': return v & 255;
      case 'I': return (v << 16) >> 16;
      case 'U': return v & 65535;
      case 'L': return v | 0;
      case 'M': return v >>> 0;
      case 'F': return Math.fround(v);
    }
    return v;
  };
  const chars = a => { let s = ''; for (const c of a) { if (!c) break; s += String.fromCharCode(c & 255); } return s; };
  const toStr = (t, v, p) => {
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return chars(v);
    if (t === 'C') return String.fromCharCode(v & 255);
    if (t === 'F') return isFinite(v) ? v.toFixed(p === undefined ? 2 : p) : (isNaN(v) ? 'nan' : 'inf');
    if (p > 1 && p !== 10) return (v >>> 0).toString(p).toUpperCase();
    return String(v);
  };

  /* ---------- лексер ---------- */
  const OPS = ['<<=', '>>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '->', '::',
    '+', '-', '*', '/', '%', '=', '<', '>', '!', '~', '&', '|', '^', '?', ':', ';', ',', '.', '(', ')', '[', ']', '{', '}'];
  const ESC = { n: 10, r: 13, t: 9, 0: 0, '\\': 92, "'": 39, '"': 34 };
  function lexLine(s, line, out) {
    let i = 0;
    const esc = () => {
      const c = s[++i];
      if (c === 'x') { const m = /^[0-9a-f]{1,2}/i.exec(s.slice(i + 1)); i += m ? m[0].length : 0; return m ? parseInt(m[0], 16) : 0; }
      return c in ESC ? ESC[c] : s.charCodeAt(i);
    };
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      if (/[A-Za-z_]/.test(c)) {
        m = /^[A-Za-z_]\w*/.exec(s.slice(i))[0]; i += m.length;
        if (/^B[01]{1,8}$/.test(m)) out.push({ t: 'num', v: parseInt(m.slice(1), 2), y: 'I', l: line });
        else out.push({ t: 'id', v: m, l: line });
        continue;
      }
      if (/\d/.test(c) || (c === '.' && /\d/.test(s[i + 1] || ''))) {
        if ((m = /^(0x[0-9a-f]+|0b[01]+)([ul]*)/i.exec(s.slice(i)))) {
          i += m[0].length; const v = Number(m[1]);
          out.push({ t: 'num', v, y: /l/i.test(m[2]) || v > 65535 ? (/u/i.test(m[2]) || v > 2147483647 ? 'M' : 'L') : v > 32767 ? 'U' : 'I', l: line }); continue;
        }
        m = /^(\d*\.?\d*(?:e[+-]?\d+)?)([ulf]*)/i.exec(s.slice(i)); i += m[0].length;
        const fl = /[.e]/i.test(m[1]) || /f/i.test(m[2]), v = /^0\d+$/.test(m[1]) ? parseInt(m[1], 8) : Number(m[1]);
        out.push({ t: 'num', v, y: fl ? 'F' : /u/i.test(m[2]) ? (/l/i.test(m[2]) || v > 65535 ? 'M' : 'U') : /l/i.test(m[2]) || v > 32767 ? 'L' : 'I', l: line });
        continue;
      }
      if (c === '"') {
        let r = ''; i++;
        while (i < s.length && s[i] !== '"') { r += s[i] === '\\' ? String.fromCharCode(esc()) : s[i]; i++; }
        if (i >= s.length) throw new CErr('Рядок у лапках не закрито', line);
        i++; const p = out[out.length - 1];
        if (p && p.t === 'str') p.v += r; else out.push({ t: 'str', v: r, l: line });
        continue;
      }
      if (c === "'") {
        i++; const v = s[i] === '\\' ? esc() : s.charCodeAt(i); i++;
        if (s[i] !== "'") throw new CErr("Символ у ' ' має бути один", line);
        i++; out.push({ t: 'num', v: (v << 24) >> 24, y: 'C', l: line }); continue;
      }
      const op = OPS.find(o => s.startsWith(o, i));
      if (!op) throw new CErr('Незрозумілий символ «' + c + '»', line);
      i += op.length; out.push({ t: 'op', v: op, l: line });
    }
    return out;
  }
  function lex(src) {
    // прибираємо коментарі, зберігаючи рядки
    src = src.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => m[0] === '/' ? m.replace(/[^\n]/g, ' ') : m);
    const macros = new Map(), raw = [];
    src.split('\n').forEach((s, k) => {
      const line = k + 1, h = /^\s*#\s*(\w+)\s*(.*)$/.exec(s);
      if (!h) { lexLine(s, line, raw); return; }
      if (h[1] === 'define') {
        const m = /^(\w+)(\(([^)]*)\))?\s*(.*)$/.exec(h[2]);
        if (!m) throw new CErr('Незрозумілий #define', line);
        raw.push({ def: m[1], m: { p: m[2] ? m[3].split(',').map(x => x.trim()).filter(Boolean) : null, b: lexLine(m[4], line, []) } });
      } else if (!/^(include|pragma)$/.test(h[1])) throw new CErr('Директива #' + h[1] + ' тут не підтримується', line);
    });
    const out = [];
    const expand = (toks, hide) => {
      for (let i = 0; i < toks.length; i++) {
        const k = toks[i];
        if (k.def) { macros.set(k.def, k.m); continue; }
        const m = k.t === 'id' && !hide.includes(k.v) && macros.get(k.v);
        if (!m) { out.push(k); continue; }
        let body = m.b;
        if (m.p) {
          if (!toks[i + 1] || toks[i + 1].v !== '(') { out.push(k); continue; }
          let d = 0, j = i + 1, cur = []; const args = [];
          for (; j < toks.length; j++) {
            const q = toks[j];
            if (q.t === 'op' && q.v === '(' && d++ === 0) continue;
            if (q.t === 'op' && q.v === ')' && --d === 0) break;
            if (q.t === 'op' && q.v === ',' && d === 1) { args.push(cur); cur = []; continue; }
            cur.push(q);
          }
          args.push(cur); i = j;
          body = body.flatMap(q => { const n = q.t === 'id' ? m.p.indexOf(q.v) : -1; return n >= 0 ? args[n] || [] : [q]; });
        }
        expand(body.map(q => ({ ...q, l: k.l })), hide.concat(k.v));
      }
    };
    expand(raw, []);
    out.push({ t: 'eof', v: 'кінець скетчу', l: src.split('\n').length });
    return out;
  }

  /* ---------- парсер ---------- */
  const TY0 = { void: 'V', bool: 'B', boolean: 'B', char: 'C', byte: 'Y', int: 'I', short: 'I', word: 'U', long: 'L', float: 'F', double: 'F', String: 'S',
    uint8_t: 'Y', int8_t: 'C', uint16_t: 'U', int16_t: 'I', uint32_t: 'M', int32_t: 'L', size_t: 'U', unsigned: 'U', signed: 'I' };
  const QUAL = new Set(['const', 'static', 'volatile', 'PROGMEM', 'constexpr', 'inline', 'extern', 'IRAM_ATTR']);
  const PREC = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  function parse(src, classes, w32) {
    const TY = w32 ? { ...TY0, int: 'L', unsigned: 'M', signed: 'L', size_t: 'M' } : TY0;
    const tk = lex(src); let p = 0;
    const structs = {}, enums = {};
    const pk = (n = 0) => tk[Math.min(p + n, tk.length - 1)], is = (v, n = 0) => pk(n).v === v && pk(n).t !== 'str';
    const fail = (m, t = pk()) => { throw new CErr(m, t.l); };
    const eat = v => is(v) ? (p++, true) : false;
    const need = (v, why) => {
      if (eat(v)) return;
      const pr = tk[p - 1] || pk();
      fail(v === ';' ? 'Бракує крапки з комою (;)' : `Очікувався знак «${v}»${why ? ' ' + why : ''}, а стоїть «${pk().v}»`, v === ';' ? pr : pk());
    };
    const ident = () => pk().t === 'id' ? tk[p++].v : fail(`Очікувалася назва, а стоїть «${pk().v}»`);
    const isType = (n = 0) => pk(n).t === 'id' && (pk(n).v in TY || QUAL.has(pk(n).v) || pk(n).v in classes || pk(n).v in structs || pk(n).v in enums || pk(n).v === 'struct');
    function type(ptrOk) {
      let st = false, u = false, b = null, lng = 0, seen = false;
      while (pk().t === 'id') {
        const v = pk().v;
        if (QUAL.has(v)) { st = st || v === 'static'; p++; continue; }
        if (v === 'struct') { p++; continue; }
        if (v === 'unsigned') { u = true; seen = true; p++; continue; }
        if (v === 'signed') { seen = true; p++; continue; }
        if (v === 'long') { lng++; seen = true; p++; continue; }
        if (b || (seen && !(v in TY))) break;
        if (v in TY) { b = TY[v]; p++; continue; }
        if (v in enums) { b = TY.int; p++; continue; }
        if (v in classes || v in structs) { b = v; p++; continue; }
        break;
      }
      if (lng && b !== 'F') b = u ? 'M' : 'L';
      else if (u) b = b === 'C' ? 'Y' : b === 'I' || !w32 ? 'U' : 'M';
      if (!b) { if (seen) b = TY.int; else fail(`Невідомий тип «${pk().v}»`); }
      let ptr = false; if (ptrOk && is('*')) { p++; ptr = true; } else if (is('*')) { if (b !== 'C') fail('Вказівники (*) не підтримуються'); p++; eat('const'); b = 'S'; }
      if (is('&')) { if (b in RANK) fail('Посилання (&) на числа не підтримуються'); p++; }
      return { t: T(b), st, ptr };
    }
    function dims() { const d = []; while (eat('[')) { d.push(is(']') ? null : expr()); need(']'); } return d; }
    function init() {
      if (is('{')) { const l = pk().l; p++; const items = []; while (!is('}')) { items.push(init()); if (!eat(',')) break; } need('}'); return { k: 'init', items, l }; }
      return assign();
    }
    function declRest(ty, st) {
      const vars = [];
      do {
        const l = pk().l, n = ident(), d = dims(), v = { n, t: ty, dims: d, st, l };
        if (eat('=')) v.init = init();
        else if (is('{')) v.init = init();
        else if (is('(')) { p++; v.args = []; while (!is(')')) { v.args.push(assign()); if (!eat(',')) break; } need(')'); if (ty.b in TY || ty.b in RANK || ty.b === 'S') { v.init = v.args[0]; v.args = null; } }
        vars.push(v);
      } while (eat(','));
      need(';'); return { k: 'decl', vars, l: vars[0].l };
    }
    function expr() { let e = assign(); while (is(',')) { const l = tk[p++].l; e = { k: 'comma', a: e, b: assign(), l }; } return e; }
    function assign() {
      const a = cond(), o = pk();
      if (o.t === 'op' && /^(=|[-+*\/%&|^]=|<<=|>>=)$/.test(o.v)) { p++; return { k: 'asg', op: o.v.slice(0, -1), a, b: is('{') ? init() : assign(), l: o.l }; }
      return a;
    }
    function cond() { const c = bin(0); if (!is('?')) return c; const l = tk[p++].l, a = assign(); need(':'); return { k: 'cond', c, a, b: assign(), l }; }
    function bin(n) {
      if (n >= PREC.length) return unary();
      let a = bin(n + 1);
      while (pk().t === 'op' && PREC[n].includes(pk().v)) { const o = tk[p++]; a = { k: 'bin', op: o.v, a, b: bin(n + 1), l: o.l }; }
      return a;
    }
    function unary() {
      const o = pk();
      if (o.t === 'op') {
        if (['-', '+', '!', '~'].includes(o.v)) { p++; return { k: 'un', op: o.v, e: unary(), l: o.l }; }
        if (o.v === '&') { p++; return unary(); }
        if (o.v === '++' || o.v === '--') { p++; return { k: 'inc', op: o.v[0], pre: true, e: unary(), l: o.l }; }
        if (o.v === '*') fail('Вказівники (*) не підтримуються');
        if (o.v === '(' && isType(1)) { let j = 1; while (isType(j)) j++; if (is('*', j)) j++; if (is(')', j)) { p++; const y = type(true); need(')'); return y.ptr ? { k: 'ptr', e: unary(), l: o.l } : { k: 'cast', t: y.t, e: unary(), l: o.l }; } }
      }
      return postfix();
    }
    function args() { const a = []; need('('); while (!is(')')) { a.push(assign()); if (!eat(',')) break; } need(')', 'у виклику'); return a; }
    function postfix() {
      let e = primary();
      for (;;) {
        const o = pk();
        if (o.t !== 'op') return e;
        if (o.v === '[') { p++; const i = expr(); need(']'); e = { k: 'idx', a: e, i, l: o.l }; }
        else if (o.v === '.' || o.v === '->') { p++; const n = ident(); e = is('(') ? { k: 'mcall', o: e, n, args: args(), l: o.l } : { k: 'mem', a: e, n, l: o.l }; }
        else if (o.v === '++' || o.v === '--') { p++; e = { k: 'inc', op: o.v[0], pre: false, e, l: o.l }; }
        else return e;
      }
    }
    function primary() {
      const o = tk[p++];
      if (o.t === 'num') return { k: 'num', v: o.v, t: T(o.y), l: o.l };
      if (o.t === 'str') return { k: 'str', v: o.v, l: o.l };
      if (o.t === 'op' && o.v === '(') { const e = expr(); need(')'); return e; }
      if (o.t === 'id') {
        if (o.v === 'sizeof') { need('('); const e = isType() ? { k: 'ty', t: type().t } : expr(); need(')'); return { k: 'sizeof', e, l: o.l }; }
        if (is('(')) {
          if (o.v in TY) { const a = args(); return o.v === 'String' ? { k: 'call', n: 'String', args: a, l: o.l } : { k: 'cast', t: T(TY[o.v]), e: a[0] || { k: 'num', v: 0, t: T('I') }, l: o.l }; }
          return { k: 'call', n: o.v, args: args(), l: o.l };
        }
        if (is('::')) { p++; return { k: 'var', n: ident(), l: o.l }; }
        return { k: 'var', n: o.v, l: o.l };
      }
      p--; fail(o.t === 'eof' ? 'Скетч обривається: перевірте закриті дужки { }' : `Тут не може стояти «${o.v}»`);
    }
    function block() { const l = pk().l; need('{'); const b = []; while (!is('}')) { if (pk().t === 'eof') fail('Бракує закритої дужки } для блоку з рядка ' + l); b.push(stmt()); } p++; return { k: 'block', b, l }; }
    function stmt() {
      const o = pk(), l = o.l;
      if (is('{')) return block();
      if (eat(';')) return { k: 'block', b: [], l };
      if (o.t === 'id') switch (o.v) {
        case 'if': { p++; need('(', 'після if'); const c = expr(); need(')'); const a = stmt(); return { k: 'if', c, a, b: eat('else') ? stmt() : null, l }; }
        case 'while': { p++; need('('); const c = expr(); need(')'); return { k: 'for', c, s: stmt(), l }; }
        case 'do': { p++; const s = stmt(); if (!eat('while')) fail('Після do { } потрібен while'); need('('); const c = expr(); need(')'); need(';'); return { k: 'do', c, s, l }; }
        case 'for': {
          p++; need('('); let i = null;
          if (!eat(';')) i = isType() ? (() => { const t = type(); return declRest(t.t, t.st); })() : (() => { const e = { k: 'expr', e: expr(), l }; need(';'); return e; })();
          const c = is(';') ? null : expr(); need(';'); const u = is(')') ? null : expr(); need(')');
          return { k: 'for', i, c, u, s: stmt(), l };
        }
        case 'switch': {
          p++; need('('); const e = expr(); need(')'); need('{'); const cs = [];
          while (!eat('}')) {
            if (pk().t === 'eof') fail('Бракує } у switch');
            if (eat('case')) { cs.push({ v: cond0(), b: [] }); need(':'); }
            else if (eat('default')) { need(':'); cs.push({ v: null, b: [] }); }
            else if (!cs.length) fail('У switch очікувався case'); else cs[cs.length - 1].b.push(stmt());
          }
          return { k: 'switch', e, cs, l };
        }
        case 'break': case 'continue': p++; need(';'); return { k: o.v, l };
        case 'return': { p++; const e = is(';') ? null : expr(); need(';'); return { k: 'ret', e, l }; }
        case 'else': fail('else без if: перевірте дужки вище');
      }
      if (isType() && !(is('(', 1))) { const t = type(); return declRest(t.t, t.st); }
      const e = expr(); need(';'); return { k: 'expr', e, l };
    }
    const cond0 = () => bin(0);
    const prog = { fns: [], globals: [], structs, enums: [] };
    while (pk().t !== 'eof') {
      if (eat(';')) continue;
      if (is('enum')) {
        p++; if (is('class')) p++; if (pk().t === 'id') enums[ident()] = 1; need('{'); let prev = null;
        while (!is('}')) { const l = pk().l, n = ident(); prev = { n, e: eat('=') ? cond0() : null, prev, l }; prog.enums.push(prev); if (!eat(',')) break; }
        need('}'); need(';'); continue;
      }
      if (is('struct') && pk(2).v === '{') {
        p++; const n = ident(), f = []; structs[n] = f; p++;
        while (!eat('}')) { const t = type(); for (const v of declRest(t.t, false).vars) f.push(v); }
        need(';'); continue;
      }
      if (is('class') || is('template')) fail('Власні class і template не підтримуються');
      if (!isType()) fail(pk().t === 'id' ? `Невідоме слово «${pk().v}». Код має бути всередині функції` : `Зайвий знак «${pk().v}» поза функцією`);
      const t = type();
      if (pk().t === 'id' && is('(', 1) && !(t.t.b in classes)) {
        const l = pk().l, n = ident(), ps = []; p++;
        if (is('void') && is(')', 1)) p++;
        while (!is(')')) { const q = type(), pn = pk().t === 'id' ? ident() : '_' + ps.length, d = dims(); if (eat('=')) assign(); ps.push({ n: pn, t: d.length ? T(q.t.b, d.map(() => 0)) : q.t }); if (!eat(',')) break; }
        need(')');
        if (eat(';')) continue;
        prog.fns.push({ n, ps, t: t.t, body: block(), l });
      } else prog.globals.push(declRest(t.t, false));
    }
    return prog;
  }

  /* ---------- генератор коду ---------- */
  const O = {}; ['PUSH', 'LDG', 'LDL', 'STG', 'STL', 'LDX', 'STX', 'DUP', 'DUP2', 'POP', 'JMP', 'JZ', 'JNZ', 'CALL', 'RET', 'BI', 'MC', 'CONV', 'STR', 'CAT',
    'ADD', 'SUB', 'MUL', 'DIV', 'IDIV', 'MOD', 'AND', 'OR', 'XOR', 'SHL', 'SHR', 'EQ', 'NE', 'LT', 'GT', 'LE', 'GE', 'NEG', 'NOT', 'INV', 'NEW', 'COPY', 'SM', 'TUCK', 'NOP'].forEach((n, i) => O[n] = i);
  const BOP = { '+': 'ADD', '-': 'SUB', '*': 'MUL', '%': 'MOD', '&': 'AND', '|': 'OR', '^': 'XOR', '<<': 'SHL', '>>': 'SHR', '==': 'EQ', '!=': 'NE', '<': 'LT', '>': 'GT', '<=': 'LE', '>=': 'GE' };
  const SM = { length: 'U', charAt: 'C', substring: 'S', indexOf: 'I', lastIndexOf: 'I', toInt: 'L', toFloat: 'F', startsWith: 'B', endsWith: 'B', equals: 'B', equalsIgnoreCase: 'B', c_str: 'S', trim: '!', toUpperCase: '!', toLowerCase: '!', replace: '!', concat: '!', remove: '!' };
  function compile(src, host) {
    const { classes, builtins, consts, objects = {} } = host;
    const ast = parse(src, Object.fromEntries(Object.entries(classes).filter(c => c[1].make)), host.w32);
    const op = [], A = [], B = [], LN = []; let line = 1;
    const em = (o, a, b) => { op.push(O[o]); A.push(a); B.push(b); LN.push(line); return op.length - 1; };
    const here = () => op.length, patch = (i, v = here()) => { A[i] = v; };
    const fail = (m, l = line) => { throw new CErr(m, l); };
    const globals = new Map(), fns = new Map(); let ng = 0, scopes = [], nl = 0, maxl = 0, cur = null, loops = [];
    ast.fns.forEach((f, i) => { if (fns.has(f.n)) fail(`Функцію ${f.n} оголошено двічі`, f.l); fns.set(f.n, { ...f, i, at: 0 }); });
    const find = n => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(n)) return scopes[i].get(n); return globals.get(n); };
    const constVal = e => {
      if (e.k === 'num') return e.v;
      if (e.k === 'var') { const g = find(e.n); if (g && g.cv !== undefined) return g.cv; if (e.n in consts) return consts[e.n][1]; }
      if (e.k === 'un') { const v = constVal(e.e); return e.op === '-' ? -v : e.op === '~' ? ~v : e.op === '!' ? +!v : v; }
      if (e.k === 'bin') { const a = constVal(e.a), b = constVal(e.b); switch (e.op) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return Math.trunc(a / b); case '%': return a % b; case '<<': return a << b; case '|': return a | b; } }
      return NaN;
    };
    const zero = t => t.d ? Array.from({ length: t.d[0] }, () => zero(T(t.b, t.d.length > 1 ? t.d.slice(1) : undefined))) : t.b === 'S' ? '' : ast.structs[t.b] ? ast.structs[t.b].map(f => zero(ftype(f))) : 0;
    const ftype = f => T(f.t.b, f.dims.length ? f.dims.map(d => constVal(d)) : undefined);
    const conv = (from, to, l) => {
      if (to.d || from.d) {
        if (to.b === 'S' && !to.d && from.b === 'C') return em('STR', 'C');
        if (!!to.d === !!from.d || from.b === 'S') return;
        fail('Масив не можна використати як одне значення', l);
      }
      if (from.b === 'V') fail('Ця функція нічого не повертає', l);
      if (to.b === 'S') { if (from.b !== 'S') em('STR', from.b); return; }
      if (from.b === 'S') { if (to.b in RANK) fail('Рядок не можна записати в числову змінну. Спробуйте .toInt()', l); return; }
      if (to.b === from.b) return;
      if (to.b in RANK && from.b in RANK) { if (from.b === 'F' && to.b !== 'F' && to.b !== 'B') em('CONV', 'L'); em('CONV', to.b); return; }
      if (to.b in RANK || from.b in RANK) fail('Несумісні типи', l);
    };
    const prom = (a, b) => { const r = Math.max(host.w32 ? 3 : 1, RANK[a.b], RANK[b.b]); return T('_IULMF'[r]); };
    const strish = t => t.b === 'S' && !t.d || (t.b === 'C' && t.d && t.d.length === 1);
    // lvalue: повертає {t, load, store}; для елементів масиву лишає на стеку (контейнер, індекс)
    function lval(e) {
      line = e.l || line;
      if (e.k === 'var') {
        const v = find(e.n);
        if (!v) fail(e.n in consts || fns.has(e.n) ? `«${e.n}» не можна змінити` : `Змінну «${e.n}» не оголошено`);
        const g = v.g ? 'G' : 'L';
        return { t: v.t, n: 0, load: () => em('LD' + g, v.s), store: () => em('ST' + g, v.s) };
      }
      if (e.k === 'idx') {
        const t = cx(e.a); if (!t.d && t.b !== 'S') fail('Квадратні дужки можна ставити лише після масиву');
        const it = cx(e.i); conv(it, T('L'));
        return { t: t.d ? T(t.b, t.d.length > 1 ? t.d.slice(1) : undefined) : T('C'), n: 2, load: () => em('LDX'), store: () => em('STX') };
      }
      if (e.k === 'mem') {
        const t = cx(e.a), s = ast.structs[t.b]; if (!s || t.d) fail(`Тут немає поля «${e.n}»`);
        const i = s.findIndex(f => f.n === e.n); if (i < 0) fail(`У структурі ${t.b} немає поля «${e.n}»`);
        em('PUSH', i); return { t: ftype(s[i]), n: 2, load: () => em('LDX'), store: () => em('STX') };
      }
      fail('Ліворуч від знака = має бути змінна');
    }
    function bool(e) { const t = cx(e); if (t.b === 'V') fail('Умова нічого не повертає'); if (t.d) fail('Масив не може бути умовою'); }
    function binop(o, ta, tb, a2) { // обидва операнди на стеку, числові
      let t = prom(ta, tb);
      if (o === '/') { if (t.b === 'F') em('DIV', 'F'); else em('IDIV', t.b); return t; }
      if (['%', '&', '|', '^', '<<', '>>'].includes(o)) { if (t.b === 'F') fail(o === '%' ? 'Остачу % можна брати лише від цілих чисел' : 'Побітові дії працюють лише з цілими числами'); if (o === '<<' || o === '>>') t = prom(ta, T('I')); }
      if (/^([=!<>]=|<|>)$/.test(o)) { em(BOP[o]); return T('B'); }
      em(BOP[o], t.b); return t;
    }
    function callArgs(args) { return args.map(a => { if (a.k === 'var' && fns.has(a.n) && !find(a.n)) { em('PUSH', fns.get(a.n).i); return 'fn'; } const t = cx(a); if (t.b === 'V') fail('Функція нічого не повертає, її не можна передати'); return t.d ? (t.b === 'C' ? 'S' : 'a' + t.b) : t.b; }); }
    function cx(e) {
      if (e.l) line = e.l;
      switch (e.k) {
        case 'num': em('PUSH', e.t.b === 'F' ? Math.fround(e.v) : e.v); return e.t;
        case 'str': em('PUSH', e.v); return T('S');
        case 'comma': cx(e.a); em('POP'); return cx(e.b);
        case 'var': {
          const v = find(e.n);
          if (v) { em(v.g ? 'LDG' : 'LDL', v.s); return v.t; }
          if (e.n in consts) { em('PUSH', consts[e.n][1]); return T(consts[e.n][0]); }
          if (fns.has(e.n)) { em('PUSH', fns.get(e.n).i); return T('fn'); }
          if (e.n in objects) { em('PUSH', objects[e.n]); return T(objects[e.n].cls); }
          fail(`Змінну «${e.n}» не оголошено`);
        }
        case 'idx': case 'mem': { const v = lval(e); v.load(); return v.t; }
        case 'un': {
          const t = cx(e.e); if (!isNum(t) && !(e.op === '!' && classes[t.b])) fail('Ця дія працює лише з числами');
          line = e.l;
          if (e.op === '!') { em('NOT'); return T('B'); }
          const r = prom(t, T('I')); if (e.op === '-') em('NEG', r.b); if (e.op === '~') em('INV', r.b); return r;
        }
        case 'inc': {
          const v = lval(e.e); if (!isNum(v.t)) fail('++ і -- працюють лише з числами');
          if (v.n) em('DUP2'); v.load();
          if (!e.pre) em('TUCK', v.n);
          em('PUSH', 1); em(e.op === '+' ? 'ADD' : 'SUB', v.t.b); v.store(); if (!e.pre) em('POP'); return v.t;
        }
        case 'asg': {
          const v = lval(e.a);
          if (v.t.d) fail('Масив не можна присвоїти цілком');
          if (e.op) {
            if (v.n) em('DUP2'); v.load();
            if (v.t.b === 'S') { if (e.op !== '+') fail('До рядка можна лише додавати'); const t = cx(e.b); if (t.b !== 'S' || t.d) em('STR', t.b); em('CAT'); }
            else { const t = cx(e.b); if (!isNum(t) || !isNum(v.t)) fail('Несумісні типи'); line = e.l; const r = binop(e.op, v.t, t); conv(r, v.t); }
          } else if (e.b.k === 'init') initVal(v.t, e.b);
          else { const t = cx(e.b); conv(t, v.t, e.l); if (ast.structs[v.t.b]) em('COPY'); }
          v.store(); return v.t;
        }
        case 'cond': {
          bool(e.c); const j = em('JZ'), ta = typeOf(e.a), tb = typeOf(e.b), t = strish(ta) || strish(tb) ? T('S') : isNum(ta) && isNum(tb) ? prom(ta, tb) : ta;
          conv(cx(e.a), t); const k = em('JMP'); patch(j); conv(cx(e.b), t); patch(k); return t;
        }
        case 'bin': {
          if (e.op === '&&' || e.op === '||') {
            const and = e.op === '&&'; bool(e.a); const j = em(and ? 'JZ' : 'JNZ'); bool(e.b); em('CONV', 'B'); const k = em('JMP'); patch(j); em('PUSH', and ? 0 : 1); patch(k); return T('B');
          }
          const ta = typeOf(e.a), tb = typeOf(e.b);
          if (strish(ta) || strish(tb)) {
            cx(e.a); if (ta.b !== 'S') em('STR', ta.b); cx(e.b); if (tb.b !== 'S') em('STR', tb.b); line = e.l;
            if (e.op === '+') { em('CAT'); return T('S'); }
            if (!BOP[e.op] || !/^([=!<>]=|<|>)$/.test(e.op)) fail(`Дія «${e.op}» не працює з рядками`);
            em(BOP[e.op]); return T('B');
          }
          if (!isNum(ta) || !isNum(tb)) fail(`Дія «${e.op}» працює лише з числами`, e.l);
          cx(e.a); cx(e.b); line = e.l; return binop(e.op, ta, tb);
        }
        case 'ptr': return cx(e.e); // (uint8_t *)buf: масив передаємо як є
        case 'cast': { const t = cx(e.e); conv(t, e.t, e.l); return e.t; }
        case 'sizeof': { const S = { B: 1, C: 1, Y: 1, I: 2, U: 2, L: 4, M: 4, F: 4, S: 6 }, t = e.e.k === 'ty' ? e.e.t : typeOf(e.e); em('PUSH', (t.d || []).reduce((a, b) => a * b, 1) * (S[t.b] || 2)); return T('U'); }
        case 'call': {
          const f = fns.get(e.n);
          if (f) {
            if (f.ps.length !== e.args.length) fail(`Функція ${e.n} чекає параметрів: ${f.ps.length}, а передано ${e.args.length}`);
            e.args.forEach((a, i) => { conv(cx(a), f.ps[i].t, e.l); if (ast.structs[f.ps[i].t.b]) em('COPY'); }); line = e.l; em('CALL', f.i, f.ps.length); return f.t;
          }
          const b = builtins[e.n];
          if (!b) fail(find(e.n) ? `«${e.n}» — це змінна, а не функція` : `Невідома функція «${e.n}». Перевірте великі й малі літери`);
          if (e.args.length < b.min || e.args.length > b.max) fail(`${e.n}: передано параметрів ${e.args.length}, а потрібно ${b.min === b.max ? b.min : b.min + '–' + b.max}`);
          const ts = callArgs(e.args); line = e.l; em('BI', b.f, ts);
          return T(typeof b.r === 'function' ? b.r(ts) : b.r);
        }
        case 'mcall': {
          const ot = typeOf(e.o);
          if (strish(ot)) {
            const r = SM[e.n]; if (!r) fail(`У String немає методу «${e.n}»`);
            if (r === '!') { const v = lval(e.o); if (v.n) em('DUP2'); v.load(); const ts = callArgs(e.args); em('SM', e.n, ts); v.store(); return T('S'); }
            cx(e.o); if (ot.b !== 'S') em('STR', 'C'); const ts = callArgs(e.args); em('SM', e.n, ts); return T(r);
          }
          const c = classes[ot.b]; if (!c || ot.d) fail(`Тут не можна викликати «${e.n}»`);
          const m = c.m[e.n]; if (!m) fail(`У ${ot.b} немає методу «${e.n}»`);
          cx(e.o); const ts = callArgs(e.args); line = e.l; em('MC', m[1], ts); return T(m[0]);
        }
      }
      fail('Незрозумілий вираз');
    }
    function typeOf(e) { if (e._t) return e._t; const n = op.length, l = line; const t = cx(e); op.length = A.length = B.length = LN.length = n; line = l; return e._t = t; }
    function initVal(t, e) { // значення ініціалізатора на стек
      if (e.k !== 'init') { if (t.d && t.b === 'C' && e.k === 'str') { em('PUSH', null); A[A.length - 1] = [...e.v].map(c => c.charCodeAt(0)); while (A[A.length - 1].length < t.d[0]) A[A.length - 1].push(0); em('COPY'); return; } const f = cx(e); conv(f, t, e.l); if (ast.structs[t.b]) em('COPY'); return; }
      em('NEW', zero(t));
      if (t.d) { if (e.items.length > t.d[0]) fail(`У масиві ${t.d[0]} місць, а значень ${e.items.length}`, e.l); const s = T(t.b, t.d.length > 1 ? t.d.slice(1) : undefined); e.items.forEach((x, i) => { em('DUP'); em('PUSH', i); initVal(s, x); em('STX'); em('POP'); }); }
      else if (ast.structs[t.b]) e.items.forEach((x, i) => { const f = ast.structs[t.b][i]; if (!f) fail('Забагато значень для структури', e.l); em('DUP'); em('PUSH', i); initVal(ftype(f), x); em('STX'); em('POP'); });
      else if (e.items.length) { em('POP'); initVal(t, e.items[0]); }
    }
    function decl(v, global) {
      line = v.l; if (v.t.b === 'V') fail('Змінна не може мати тип void');
      const g = global || v.st, sc = global ? globals : scopes[scopes.length - 1];
      if (sc.has(v.n)) fail(`Змінну «${v.n}» оголошено двічі`);
      let d = v.dims.length ? v.dims.map((x, i) => x ? constVal(x) : i === 0 && v.init ? (v.init.k === 'str' ? v.init.v.length + 1 : (v.init.items || []).length) : NaN) : undefined;
      if (d && d.some(x => !(x > 0 && x <= 4096))) fail(`Розмір масиву «${v.n}» має бути сталим числом від 1 до 4096`);
      const t = T(v.t.b, d), sl = { t, g, s: g ? ng++ : nl++ }; if (!g) maxl = Math.max(maxl, nl);
      const gen = () => {
        line = v.l;
        if (classes[t.b]) { const ts = callArgs(v.args || []); em('BI', (vm, a) => classes[t.b].make(vm, a), ts); }
        else if (v.init) initVal(t, v.init); else em('NEW', zero(t));
        em(g ? 'STG' : 'STL', sl.s); em('POP');
      };
      if (g && v.init && v.init.k !== 'init' && !d) { const c = (() => { try { return constVal(v.init); } catch { return NaN; } })(); if (!isNaN(c)) sl.cv = c; }
      if (g && !global) { statics.push({ gen, scopes: scopes.slice() }); } else gen();
      sc.set(v.n, sl);
    }
    const statics = [];
    function sx(s) {
      line = s.l || line;
      switch (s.k) {
        case 'block': { scopes.push(new Map()); const k = nl; s.b.forEach(sx); nl = k; scopes.pop(); return; }
        case 'decl': s.vars.forEach(v => decl(v, false)); return;
        case 'expr': cx(s.e); em('POP'); return;
        case 'if': { bool(s.c); const j = em('JZ'); sx1(s.a); if (s.b) { const k = em('JMP'); patch(j); sx1(s.b); patch(k); } else patch(j); return; }
        case 'for': {
          scopes.push(new Map()); const k = nl; if (s.i) sx(s.i);
          const top = here(); let j = -1; if (s.c) { bool(s.c); j = em('JZ'); }
          const L = { b: [], c: [] }; loops.push(L); sx1(s.s); L.c.forEach(i => patch(i)); if (s.u) { cx(s.u); em('POP'); } em('JMP', top); if (j >= 0) patch(j); L.b.forEach(i => patch(i)); loops.pop(); nl = k; scopes.pop(); return;
        }
        case 'do': { const top = here(), L = { b: [], c: [] }; loops.push(L); sx1(s.s); L.c.forEach(i => patch(i)); bool(s.c); em('JNZ', top); L.b.forEach(i => patch(i)); loops.pop(); return; }
        case 'switch': {
          scopes.push(new Map()); const k = nl, sl = nl++; maxl = Math.max(maxl, nl); cx(s.e); em('STL', sl); em('POP');
          const L = { b: [], c: null }; loops.push(L); const js = s.cs.map(c => { if (!c.v) return -1; em('LDL', sl); cx(c.v); em('EQ'); return em('JNZ'); }); const df = em('JMP'); let hasD = false;
          s.cs.forEach((c, i) => { if (c.v) patch(js[i]); else { patch(df); hasD = true; } c.b.forEach(sx); }); if (!hasD) patch(df); L.b.forEach(i => patch(i)); loops.pop(); nl = k; scopes.pop(); return;
        }
        case 'break': if (!loops.length) fail('break поза циклом'); loops[loops.length - 1].b.push(em('JMP')); return;
        case 'continue': { const L = [...loops].reverse().find(x => x.c); if (!L) fail('continue поза циклом'); L.c.push(em('JMP')); return; }
        case 'ret': if (s.e) { if (cur.t.b === 'V') fail('Функція void не може повертати значення'); conv(cx(s.e), cur.t, s.l); } else em('PUSH', 0); em('RET'); return;
      }
    }
    const sx1 = s => sx(s.k === 'decl' ? { k: 'block', b: [s], l: s.l } : s);
    if (!fns.has('setup')) fail('У скетчі немає функції void setup()', 1);
    if (!fns.has('loop')) fail('У скетчі немає функції void loop()', 1);
    ast.enums.forEach(e => { e.val = e.e ? constVal(e.e) : e.prev ? e.prev.val + 1 : 0; globals.set(e.n, { t: T('I'), g: true, s: ng++, cv: e.val }); em('PUSH', e.val); em('STG', ng - 1); em('POP'); });
    ast.globals.forEach(d => d.vars.forEach(v => decl(v, true)));
    const jm = em('JMP'); const list = [...fns.values()];
    for (const f of list) {
      cur = f; f.at = here(); scopes = [new Map()]; nl = maxl = 0;
      f.ps.forEach(p => scopes[0].set(p.n, { t: p.t, s: nl++ })); maxl = nl;
      sx(f.body); em('PUSH', 0); em('RET'); f.nl = maxl;
    }
    patch(jm); statics.forEach(s => { scopes = s.scopes; s.gen(); });
    em('CALL', fns.get('setup').i, 0); em('POP'); const top = em('CALL', fns.get('loop').i, 0); em('POP'); em('JMP', top);
    return { op, A, B, LN, fns: list.map(f => ({ at: f.at, nl: f.nl, n: f.n })), ng };
  }

  /* ---------- машина ---------- */
  const deep = a => Array.isArray(a) ? a.map(deep) : a;
  const strM = (n, s, a) => {
    switch (n) {
      case 'length': return s.length; case 'charAt': return s.charCodeAt(a[0]) || 0; case 'substring': return s.substring(a[0], a[1]);
      case 'indexOf': case 'lastIndexOf': return s[n](typeof a[0] === 'number' ? String.fromCharCode(a[0]) : a[0], a[1]);
      case 'toInt': return parseInt(s, 10) | 0; case 'toFloat': return parseFloat(s) || 0; case 'startsWith': return +s.startsWith(a[0]); case 'endsWith': return +s.endsWith(a[0]);
      case 'equals': return +(s === a[0]); case 'equalsIgnoreCase': return +(s.toLowerCase() === a[0].toLowerCase()); case 'c_str': return s;
      case 'trim': return s.trim(); case 'toUpperCase': return s.toUpperCase(); case 'toLowerCase': return s.toLowerCase();
      case 'remove': return s.slice(0, a[0]) + (a[1] === undefined ? '' : s.slice(a[0] + a[1]));
    }
  };
  class VM {
    constructor(prog, host) { this.p = prog; this.host = host; this.g = new Array(prog.ng).fill(0); this.l = []; this.s = []; this.fr = []; this.fp = 0; this.nl = 0; this.pc = 0; this.t = 0; }
    err(m) { const e = new CErr(m, this.p.LN[this.cpc]); throw e; }
    call(i, n) {
      const f = this.p.fns[i]; if (this.fr.length > 200) this.err('Забагато вкладених викликів: функція викликає сама себе');
      const nf = this.fp + this.nl; for (let k = n - 1; k >= 0; k--) this.l[nf + k] = this.s.pop();
      this.fr.push(this.pc, this.fp, this.nl); this.fp = nf; this.nl = f.nl; this.pc = f.at;
    }
    interrupt(i) { const d = this.fr.length, t = this.t; this.call(i, 0); let n = 0; while (this.fr.length > d && n++ < 40) this.run(this.t + 100, d); this.s.pop(); this.t = t; }
    run(until, depth = -1) {
      const { op, A, B } = this.p, s = this.s, l = this.l, g = this.g; let n = 0;
      while (this.t < until) {
        const pc = this.cpc = this.pc++, a = A[pc], b = B[pc]; this.t += 0.15;
        let x, y;
        switch (op[pc]) {
          case O.PUSH: s.push(a); break;
          case O.LDG: s.push(g[a]); break;
          case O.LDL: s.push(l[this.fp + a]); break;
          case O.STG: g[a] = s[s.length - 1]; break;
          case O.STL: l[this.fp + a] = s[s.length - 1]; break;
          case O.LDX: y = s.pop(); x = s.pop(); if (typeof x === 'string') { s.push(x.charCodeAt(y) || 0); break; } if (!(y >= 0 && y < x.length)) this.err(`Вихід за межі масиву: елемент ${y}, а всього їх ${x.length} (від 0 до ${x.length - 1})`); s.push(x[y]); break;
          case O.STX: { const v = s.pop(); y = s.pop(); x = s.pop(); if (typeof x === 'string') this.err('Окрему літеру String не можна змінити'); if (!(y >= 0 && y < x.length)) this.err(`Вихід за межі масиву: елемент ${y}, а всього їх ${x.length} (від 0 до ${x.length - 1})`); x[y] = v; s.push(v); break; }
          case O.DUP: s.push(s[s.length - 1]); break;
          case O.DUP2: s.push(s[s.length - 2], s[s.length - 1]); break;
          case O.TUCK: x = s[s.length - 1]; s.splice(s.length - 1 - a, 0, x); break;
          case O.POP: s.pop(); break;
          case O.JMP: this.pc = a; break;
          case O.JZ: if (!s.pop()) this.pc = a; break;
          case O.JNZ: if (s.pop()) this.pc = a; break;
          case O.CALL: this.call(a, b); break;
          case O.RET: this.nl = this.fr.pop(); this.fp = this.fr.pop(); this.pc = this.fr.pop(); if (this.fr.length === depth) return; break;
          case O.BI: { const v = b.length ? s.splice(s.length - b.length) : []; x = a(this, v, b); s.push(x === undefined ? 0 : x === true ? 1 : x === false ? 0 : x); break; }
          case O.MC: { const v = b.length ? s.splice(s.length - b.length) : []; const o = s.pop(); x = a(this, o, v, b); s.push(x === undefined ? 0 : x === true ? 1 : x === false ? 0 : x); break; }
          case O.SM: { const v = b.length ? s.splice(s.length - b.length) : []; x = s.pop(); if (Array.isArray(x)) x = chars(x); if (a === 'concat') s.push(x + toStr(b[0], v[0])); else if (a === 'replace') s.push(x.split(toStr(b[0], v[0])).join(toStr(b[1], v[1]))); else s.push(strM(a, x, v)); break; }
          case O.CONV: s.push(wrap(a, s.pop())); break;
          case O.STR: s.push(toStr(a, s.pop())); break;
          case O.CAT: y = s.pop(); s.push(s.pop() + y); break;
          case O.ADD: y = s.pop(); s.push(wrap(a, s.pop() + y)); break;
          case O.SUB: y = s.pop(); s.push(wrap(a, s.pop() - y)); break;
          case O.MUL: y = s.pop(); x = s.pop(); s.push(a === 'F' ? Math.fround(x * y) : wrap(a, Math.imul(x, y))); this.t += 0.4; break;
          case O.DIV: y = s.pop(); s.push(Math.fround(s.pop() / y)); this.t += 5; break;
          case O.IDIV: y = s.pop(); x = s.pop(); s.push(y ? wrap(a, Math.trunc(x / y)) : -1); this.t += 5; break;
          case O.MOD: y = s.pop(); x = s.pop(); s.push(y ? wrap(a, x % y) : 0); this.t += 5; break;
          case O.AND: y = s.pop(); s.push(wrap(a, s.pop() & y)); break;
          case O.OR: y = s.pop(); s.push(wrap(a, s.pop() | y)); break;
          case O.XOR: y = s.pop(); s.push(wrap(a, s.pop() ^ y)); break;
          case O.SHL: y = s.pop(); s.push(wrap(a, y > 31 ? 0 : s.pop() << y)); break;
          case O.SHR: y = s.pop(); x = s.pop(); s.push(a === 'M' || a === 'U' ? wrap(a, x >>> y) : x >> y); break;
          case O.EQ: y = s.pop(); s.push(s.pop() === y ? 1 : 0); break;
          case O.NE: y = s.pop(); s.push(s.pop() !== y ? 1 : 0); break;
          case O.LT: y = s.pop(); s.push(s.pop() < y ? 1 : 0); break;
          case O.GT: y = s.pop(); s.push(s.pop() > y ? 1 : 0); break;
          case O.LE: y = s.pop(); s.push(s.pop() <= y ? 1 : 0); break;
          case O.GE: y = s.pop(); s.push(s.pop() >= y ? 1 : 0); break;
          case O.NEG: s.push(wrap(a, -s.pop())); break;
          case O.NOT: s.push(s.pop() ? 0 : 1); break;
          case O.INV: s.push(wrap(a, ~s.pop())); break;
          case O.NEW: s.push(deep(a)); break;
          case O.COPY: s.push(deep(s.pop())); break;
        }
        if (++n > 2e6) return;
      }
    }
  }
  G.Cpp = { compile, VM, CErr, toStr, wrap, chars };
})(typeof window !== 'undefined' ? window : globalThis);
