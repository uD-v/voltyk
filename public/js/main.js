// Порядок запуску: шрифти потрібні раніше за моделі, бо написи на платах малюються один раз.
(async () => {
  'use strict';
  const add = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.append(s); });
  const fonts = Promise.all(['600 20px Onest', '800 20px Onest', '600 20px "JetBrains Mono"'].flatMap(f => [document.fonts.load(f, 'Схема'), document.fonts.load(f, 'LED')])).catch(() => { });
  try {
    await Promise.all([add('/vendor/three.min.js'), Promise.race([fonts, new Promise(r => setTimeout(r, 3000))])]);
    for (const f of ['cpp', 'sim', 'examples', 'models', 'info', 'guide', 'case', 'shop', 'phone', 'app']) await add(`/js/${f}.js`);
    document.getElementById('boot').remove();
  } catch (e) {
    console.error(e); const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl'); } catch { return false; } })();
    document.getElementById('bootm').textContent = gl ? 'Не вдалося завантажити стіл. Оновіть сторінку' : 'Браузер не підтримує WebGL. Увімкніть апаратне прискорення або відкрийте в іншому браузері';
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => { });
})();
