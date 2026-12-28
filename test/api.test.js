import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';
import { config } from '../server/config.js';

async function up(env = {}) {
  const db = openDb(':memory:'), server = createApp({ db, cfg: config({ TRUST_PROXY: '1', ...env }) }); await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const client = () => { let cookie = ''; return async (method, path, body, headers = {}) => { const r = await fetch(base + path, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), cookie, ...headers } }), sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { } return { s: r.status, j, t, h: r.headers, sc }; }; };
  return { client, base, db, close: () => new Promise(r => { server.close(() => { db.close(); r(); }); server.closeAllConnections(); }) };
}
const scheme = (name = 'Моя') => ({ name, parts: [{ id: 'a', type: 'led', x: 0, z: 0, r: 0, props: { c: 'red' } }], wires: [], solder: [], case: { shape: 'hex' }, evil: 1 });

test('акаунт, схеми й межі доступу', async () => {
  const a = await up(), u = a.client(), v = a.client();
  try {
    assert.equal((await u('GET', '/api/health')).j.ok, true);
    assert.equal((await u('GET', '/api/projects')).s, 401);
    assert.equal((await u('POST', '/api/register', { login: 'я', password: 'довгийпароль' })).s, 400);
    assert.equal((await u('POST', '/api/register', { login: 'Марко', password: 'коротк' })).s, 400);
    const r = await u('POST', '/api/register', { login: 'Марко', password: 'довгийпароль' }); assert.equal(r.s, 200); assert.match(r.sc, /HttpOnly; SameSite=Lax/);
    assert.equal((await v('POST', '/api/register', { login: 'марко', password: 'довгийпароль' })).s, 409);
    assert.equal((await v('POST', '/api/register', { login: 'olena', password: 'іншийпароль' })).s, 200);
    const p = (await u('POST', '/api/projects', scheme())).j.project; assert.equal((await u('POST', '/api/projects', scheme())).j.project.id, p.id, 'та сама назва перезаписує'); assert.equal((await u('GET', '/api/projects/' + p.id)).j.project.data.case.shape, 'hex');
    const g = (await u('GET', '/api/projects/' + p.id)).j.project; assert.equal(g.data.parts[0].type, 'led'); assert.equal('evil' in g.data, false);
    assert.equal((await v('GET', '/api/projects/' + p.id)).s, 404); assert.equal((await v('DELETE', '/api/projects/' + p.id)).s, 404); assert.equal((await v('GET', '/api/projects')).j.projects.length, 0);
    const { id } = (await u('POST', '/api/shares', scheme('Спільна'))).j; assert.equal((await a.client()('GET', '/api/shares/' + id)).j.data.name, 'Спільна'); assert.equal((await a.client()('POST', '/api/shares', scheme())).s, 401);
    assert.equal((await u('POST', '/api/password', { current: 'не той', password: 'новийпароль1' })).s, 403);
    const old = a.client(); await old('POST', '/api/login', { login: 'МАРКО', password: 'довгийпароль' }); assert.equal((await old('GET', '/api/me')).j.user.login, 'Марко');
    assert.equal((await u('POST', '/api/password', { current: 'довгийпароль', password: 'новийпароль1' })).s, 200); assert.equal((await old('GET', '/api/me')).j.user, null, 'інші сеанси завершено'); assert.equal((await u('GET', '/api/me')).j.user.login, 'Марко');
    assert.equal((await old('POST', '/api/login', { login: 'Марко', password: 'довгийпароль' })).s, 401);
    assert.equal((await u('DELETE', '/api/projects/' + p.id)).s, 200); assert.equal((await u('POST', '/api/account/delete', { current: 'новийпароль1' })).s, 200); assert.equal((await a.client()('GET', '/api/shares/' + id)).s, 404);
    await v('POST', '/api/logout'); assert.equal((await v('GET', '/api/projects')).s, 401);
  } finally { await a.close(); }
});
test('захист запитів', async () => {
  const a = await up({ PUBLIC_ORIGIN: 'https://voltyk.test', ALLOW_REGISTRATION: 'false' }), c = a.client();
  try {
    assert.equal((await c('POST', '/api/login', { login: 'x', password: 'y' }, { origin: 'https://evil.test' })).s, 403);
    assert.equal((await c('POST', '/api/login', { login: 'x', password: 'y' }, { origin: 'https://voltyk.test' })).s, 401);
    assert.equal((await c('POST', '/api/register', { login: 'marko', password: 'довгийпароль' })).s, 403);
    assert.equal((await c('POST', '/api/login', '{бите')).s, 400); assert.equal((await c('POST', '/api/login', 'a=1', { 'Content-Type': 'text/plain' })).s, 415);
    assert.equal((await c('POST', '/api/login', { login: 'x'.repeat(600000) })).s, 413);
    let last; for (let i = 0; i < 12; i++) last = await c('POST', '/api/login', { login: 'жертва', password: 'z' }, { 'x-real-ip': '9.9.9.9' }); assert.equal(last.s, 429); assert.equal((await c('POST', '/api/login', { login: 'жертва', password: 'z' }, { 'x-real-ip': '8.8.8.8' })).s, 401);
    assert.match((await c('POST', '/api/logout')).sc, /; Secure/);
  } finally { await a.close(); }
});
test('статика', async () => {
  const a = await up(), c = a.client();
  try {
    const i = await c('GET', '/'); assert.equal(i.s, 200); assert.match(i.h.get('content-security-policy'), /script-src 'self'/); assert.doesNotMatch(i.t, /<script>|https:\/\/(cdn|fonts)/); assert.equal((await c('GET', '/', undefined, { 'if-none-match': i.h.get('etag') })).s, 304);
    assert.equal((await c('GET', '/s/abc_DEF-1')).t, i.t); for (const p of ['/../package.json', '/%2e%2e/server/app.js', '/server/app.js', '/.env', '/api/nope', '/toString']) assert.equal((await c('GET', p)).s, 404, p);
    for (const m of i.t.matchAll(/(?:src|href)="(\/[^"#]*)"/g)) assert.equal((await c('GET', m[1])).s, 200, m[1]);
    const sw = (await c('GET', '/sw.js')).t, shell = eval(sw.match(/const SHELL = (.*);/)[1]); for (const u of shell) assert.equal((await c('GET', u)).s, 200, u);
  } finally { await a.close(); }
});
