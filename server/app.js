import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { hashPassword, checkPassword, newToken, tokenHash, shareId, Limiter, SESSION_MS } from './auth.js';
import { loadStatic } from './static.js';

const MAX_BODY = 512 * 1024, MAX_PROJECTS = 200, MAX_SHARES = 500, COOKIE = 'voltyk_sid';
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m, s = 400) => { throw new HttpError(s, m); };

function readJson(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) bad('Очікується JSON', 415);
  return new Promise((ok, no) => {
    const parts = []; let n = 0, over = false;
    req.on('data', c => { n += c.length; if (n > MAX_BODY) { if (!over) { over = true; parts.length = 0; no(new HttpError(413, 'Схема завелика')); } } else parts.push(c); });
    req.on('end', () => { if (over) return; try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); v && typeof v === 'object' ? ok(v) : no(new HttpError(400, 'Очікується об’єкт')); } catch { no(new HttpError(400, 'Пошкоджений JSON')); } });
    req.on('error', no);
  });
}
const cleanLogin = v => { const s = typeof v === 'string' ? v.normalize('NFKC').trim() : ''; if (!/^[\p{L}\p{N}_.-]{3,32}$/u.test(s)) bad('Логін: від 3 до 32 знаків, лише літери, цифри та . _ -'); return s; };
const cleanPass = v => { if (typeof v !== 'string' || v.length < 8 || v.length > 200) bad('Пароль: щонайменше 8 знаків'); return v; };
const cleanProject = d => {
  if (!d || typeof d !== 'object' || !Array.isArray(d.parts) || !Array.isArray(d.wires) || d.parts.length > 200 || d.wires.length > 400) bad('Це не схожа на схему структура');
  return JSON.stringify({ name: String(d.name ?? '').slice(0, 80), parts: d.parts, wires: d.wires, solder: Array.isArray(d.solder) ? d.solder.slice(0, 2000) : [], ...(d.sv === 2 ? { sv: 2 } : {}), ...(Array.isArray(d.burn) && d.burn.length ? { burn: d.burn.slice(0, 300) } : {}), ...(d.case && typeof d.case === 'object' && !Array.isArray(d.case) ? { case: d.case } : {}) });
};

export function createApp({ db, cfg, log = console }) {
  const files = loadStatic(fileURLToPath(new URL('../public/', import.meta.url)));
  const q = {
    userByKey: db.prepare('SELECT * FROM users WHERE login_key = ?'), userById: db.prepare('SELECT * FROM users WHERE id = ?'),
    addUser: db.prepare('INSERT INTO users (login, login_key, pass, created_at) VALUES (?, ?, ?, ?)'), setPass: db.prepare('UPDATE users SET pass = ? WHERE id = ?'), delUser: db.prepare('DELETE FROM users WHERE id = ?'),
    session: db.prepare('SELECT u.id, u.login, s.token_hash, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?'),
    addSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'), extend: db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?'),
    delSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'), delSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'), sweep: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
    projects: db.prepare('SELECT id, name, updated_at AS updatedAt FROM projects WHERE user_id = ? ORDER BY updated_at DESC, id DESC'), project: db.prepare('SELECT id, name, data, updated_at AS updatedAt FROM projects WHERE id = ? AND user_id = ?'), hasProject: db.prepare('SELECT 1 FROM projects WHERE user_id = ? AND name = ?'), countProjects: db.prepare('SELECT count(*) AS n FROM projects WHERE user_id = ?'),
    saveProject: db.prepare('INSERT INTO projects (user_id, name, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, name) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at RETURNING id, name, updated_at AS updatedAt'),
    delProject: db.prepare('DELETE FROM projects WHERE id = ? AND user_id = ?'),
    share: db.prepare('SELECT data FROM shares WHERE id = ?'), addShare: db.prepare('INSERT INTO shares (id, user_id, data, created_at) VALUES (?, ?, ?, ?)'), countShares: db.prepare('SELECT count(*) AS n FROM shares WHERE user_id = ?'),
    ping: db.prepare('SELECT 1 AS ok')
  };
  const lim = { login: new Limiter(60, 15 * 60e3), account: new Limiter(10, 15 * 60e3), register: new Limiter(40, 3600e3), share: new Limiter(40, 3600e3), write: new Limiter(600, 10 * 60e3) };
  const secure = cfg.origin.startsWith('https://'), cookie = (v, age) => `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;
  const dummy = hashPassword(newToken()); // щоб відповідь на невідомий логін тривала стільки ж
  const ipOf = req => cfg.trustProxy && req.headers['x-real-ip'] || req.socket.remoteAddress || '?';
  const limit = (l, key) => { if (!l.take(key)) bad('Забагато спроб. Зачекайте кілька хвилин', 429); };
  const sidOf = req => { const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(req.headers.cookie || ''); return m && m[1]; };
  const current = (req, res) => {
    const sid = sidOf(req); if (!sid) return null; const now = Date.now(), s = q.session.get(tokenHash(sid), now); if (!s) return null;
    if (s.expires_at - now < SESSION_MS / 2) { q.extend.run(now + SESSION_MS, s.token_hash); res.setHeader('Set-Cookie', cookie(sid, SESSION_MS / 1000)); }
    return s;
  };
  const need = (req, res) => current(req, res) || bad('Спершу увійдіть', 401);
  const signIn = (res, u) => { const t = newToken(); q.addSession.run(tokenHash(t), u.id, Date.now() + SESSION_MS); res.setHeader('Set-Cookie', cookie(t, SESSION_MS / 1000)); return { user: { login: u.login } }; };

  const routes = {
    'GET /api/health': () => ({ ok: q.ping.get().ok === 1 }),
    'GET /api/me': (req, res) => { const u = current(req, res); return { user: u ? { login: u.login } : null, registration: cfg.registration }; },
    'POST /api/register': async (req, res) => {
      if (!cfg.registration) bad('Реєстрацію на цьому сервері вимкнено', 403); limit(lim.register, ipOf(req));
      const b = await readJson(req), login = cleanLogin(b.login), pass = await hashPassword(cleanPass(b.password)), key = login.toLowerCase();
      if (q.userByKey.get(key)) bad('Такий логін уже зайнятий', 409);
      const id = Number(q.addUser.run(login, key, pass, Date.now()).lastInsertRowid); return signIn(res, { id, login });
    },
    'POST /api/login': async (req, res) => {
      limit(lim.login, ipOf(req)); const b = await readJson(req), key = String(b.login ?? '').normalize('NFKC').trim().toLowerCase().slice(0, 64); limit(lim.account, key + '|' + ipOf(req));
      const u = q.userByKey.get(key), ok = await checkPassword(String(b.password ?? '').slice(0, 200), u ? u.pass : await dummy);
      if (!u || !ok) bad('Неправильний логін або пароль', 401); return signIn(res, u);
    },
    'POST /api/logout': (req, res) => { const s = sidOf(req); if (s) q.delSession.run(tokenHash(s)); res.setHeader('Set-Cookie', cookie('', 0)); return { ok: true }; },
    'POST /api/password': async (req, res) => {
      const me = need(req, res); limit(lim.account, 'p' + me.id); const b = await readJson(req);
      if (!await checkPassword(String(b.current ?? '').slice(0, 200), q.userById.get(me.id).pass)) bad('Поточний пароль неправильний', 403);
      q.setPass.run(await hashPassword(cleanPass(b.password)), me.id); q.delSessions.run(me.id); return signIn(res, me);
    },
    'POST /api/account/delete': async (req, res) => {
      const me = need(req, res); limit(lim.account, 'p' + me.id); const b = await readJson(req);
      if (!await checkPassword(String(b.current ?? '').slice(0, 200), q.userById.get(me.id).pass)) bad('Пароль неправильний', 403);
      q.delUser.run(me.id); res.setHeader('Set-Cookie', cookie('', 0)); return { ok: true };
    },
    'GET /api/projects': (req, res) => ({ projects: q.projects.all(need(req, res).id) }),
    'POST /api/projects': async (req, res) => {
      const me = need(req, res); limit(lim.write, me.id); const b = await readJson(req), data = cleanProject(b), name = String(b.name ?? '').trim().slice(0, 80) || 'Без назви';
      if (!q.hasProject.get(me.id, name) && q.countProjects.get(me.id).n >= MAX_PROJECTS) bad(`Можна зберегти до ${MAX_PROJECTS} схем. Видаліть зайві`, 409);
      return { project: q.saveProject.get(me.id, name, data, Date.now()) };
    },
    'GET /api/projects/:id': (req, res, id) => { const p = q.project.get(Number(id), need(req, res).id); if (!p) bad('Схему не знайдено', 404); return { project: { ...p, data: JSON.parse(p.data) } }; },
    'DELETE /api/projects/:id': (req, res, id) => { if (!q.delProject.run(Number(id), need(req, res).id).changes) bad('Схему не знайдено', 404); return { ok: true }; },
    'POST /api/shares': async (req, res) => {
      const me = need(req, res); limit(lim.share, me.id); const data = cleanProject(await readJson(req)); if (q.countShares.get(me.id).n >= MAX_SHARES) bad('Забагато посилань на цьому акаунті', 409);
      const id = shareId(); q.addShare.run(id, me.id, data, Date.now()); return { id };
    },
    'GET /api/shares/:id': (req, res, id) => { const s = q.share.get(id); if (!s) bad('Посилання не знайдено або його видалено', 404); return { data: JSON.parse(s.data) }; }
  };
  const find = (method, path) => { const r = routes[`${method} ${path}`]; if (r) return [r]; const m = /^(\/api\/(projects|shares))\/([\w-]{1,40})$/.exec(path); return m && (m[2] === 'shares' || /^\d{1,15}$/.test(m[3])) && routes[`${method} ${m[1]}/:id`] ? [routes[`${method} ${m[1]}/:id`], m[3]] : null; };
  // запити, що змінюють дані, приймаємо лише з власних сторінок
  const sameSite = req => { const o = req.headers.origin; if (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) return false; if (!o) return true; if (cfg.origin) return o === cfg.origin; try { return new URL(o).host === req.headers.host; } catch { return false; } };

  const server = createServer(async (req, res) => {
    const h = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': CSP, 'Cross-Origin-Opener-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()' }; for (const k in h) res.setHeader(k, h[k]);
    const send = (status, o) => { const b = JSON.stringify(o); res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(b) }); res.end(b); };
    try {
      const path = (req.url || '/').split('?')[0];
      if (path.startsWith('/api/')) {
        const r = find(req.method, path); if (!r) bad('Немає такої адреси', 404); if (req.method !== 'GET' && !sameSite(req)) bad('Запит з іншого сайту відхилено', 403);
        return send(200, await r[0](req, res, r[1]));
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') bad('Метод не підтримується', 405);
      const f = files.get(path === '/' || /^\/s\/[\w-]{1,40}$/.test(path) ? '/index.html' : path); if (!f) bad('Немає такої сторінки', 404);
      if (path === '/sw.js') res.setHeader('Service-Worker-Allowed', '/');
      const head = { ETag: f.etag, 'Cache-Control': f.cache }; if (req.headers['if-none-match'] === f.etag || req.headers['if-none-match'] === 'W/' + f.etag) { res.writeHead(304, head); return res.end(); }
      res.writeHead(200, { ...head, 'Content-Type': f.type, 'Content-Length': f.body.length }); res.end(req.method === 'HEAD' ? undefined : f.body);
    } catch (e) {
      if (!(e instanceof HttpError)) log.error(req.method, req.url, e);
      if (res.headersSent) return res.destroy(); if (e.status === 413) res.setHeader('Connection', 'close'); send(e.status || 500, { error: e instanceof HttpError ? e.message : 'Помилка сервера' });
    }
  });
  server.requestTimeout = 30e3; server.headersTimeout = 15e3; server.keepAliveTimeout = 65e3;
  const timer = setInterval(() => q.sweep.run(Date.now()), 3600e3); timer.unref(); server.on('close', () => clearInterval(timer));
  return server;
}
