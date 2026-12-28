// Зв'язок із сервером. Якщо його немає, стіл працює далі, а схеми лишаються в браузері.
window.Cloud = (() => {
  'use strict';
  async function call(method, url, body) {
    let r; try { r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body), credentials: 'same-origin' }); } catch { throw new Error('Немає зв’язку із сервером'); }
    const o = await r.json().catch(() => ({})); if (r.status === 401 && url !== '/api/login') C.user = null; if (!r.ok) throw new Error(o.error || 'Сервер не відповідає. Спробуйте трохи згодом'); return o;
  }
  const C = {
    user: null, registration: true, get: u => call('GET', u), post: (u, b) => call('POST', u, b), del: u => call('DELETE', u),
    async sign(kind, login, password) { C.user = (await call('POST', '/api/' + kind, { login, password })).user; },
    async logout() { await call('POST', '/api/logout'); C.user = null; }
  };
  C.ready = call('GET', '/api/me').then(o => { C.user = o.user; C.registration = o.registration; }).catch(() => { });
  return C;
})();
