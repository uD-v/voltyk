// Телефонний режим: розкладка, шторки, клавіатура, лупа під пальцем і встановлення на екран.
((G) => {
  'use strict';
  const $ = s => document.querySelector(s), P = '(max-width:720px) and (min-height:501px)', L = '(max-height:500px)';
  document.body.append(Object.assign(document.createElement('style'), { textContent: `
:root{--st:env(safe-area-inset-top,0px);--sb:env(safe-area-inset-bottom,0px);--sl:env(safe-area-inset-left,0px);--sr:env(safe-area-inset-right,0px);--kb:0px;--vt:0px;--lo:max(8px,calc(var(--sb) - 10px));--tb:calc(var(--lo) + 68px)}
html{-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent}
html,body,button,label,a,img,svg,canvas{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
body{position:fixed;inset:0;height:auto;touch-action:manipulation}
input,textarea,#out,#err{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}
#top{top:calc(12px + var(--st));left:calc(12px + var(--sl));right:calc(12px + var(--sr))}#tools{left:calc(12px + var(--sl))}
#more{display:none}
#prop{z-index:6}#prop .x{position:sticky;float:right;top:-6px;right:auto;margin:-8px -10px 0 0;background:var(--bg);z-index:2}#prop h2{padding-right:0}
#lens{position:fixed;width:124px;height:124px;border-radius:50%;border:4px solid #fff;box-shadow:0 8px 30px #0a1a3370;pointer-events:none;z-index:8;background:#12233f}
#inst{position:fixed;z-index:7;left:calc(8px + var(--sl));right:calc(8px + var(--sr));bottom:calc(var(--tb) + 8px);max-width:460px;margin:auto;padding:14px 16px}body:has(.side:not([hidden]),#prop:not([hidden]),#hud:not([hidden])) #inst{display:none}#inst b{display:block;font-size:17px;margin-bottom:3px}#inst .row{margin-top:11px}
@media(pointer:coarse){#ed pre,#ed textarea{font-size:16px}#p-case input,#p-less input,dialog input,#mon input,#find,select{font-size:16px!important}
.pan button:active,.btn:active,#run:active{transform:scale(.95)}button{transition:transform .08s}.btn:hover{background:var(--fill)}.btn.main:hover{background:var(--yel)}.btn.red:hover,#run:hover{background:var(--red)}#run.on:hover{background:#12233f}}
@media ${P},${L}{#more{display:grid}#acts:not(.open) .m{display:none}#more[aria-expanded=true]{background:var(--fill);color:var(--blue)}
#runt{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}#bar h1{display:none}}
@media ${P}{
#top{top:calc(8px + var(--st));left:calc(8px + var(--sl));right:calc(8px + var(--sr));flex-wrap:nowrap}
#run{width:52px;padding:0;justify-content:center;margin-left:auto;flex:none}
#bar{flex:none}#bar button{padding:0 6px;font-size:14px;white-space:nowrap}#bar .dv{margin:0 2px}#csp{font-size:11px;margin-left:3px}
body:has(.side:not(#p-case):not([hidden])) #p-case{display:none}
#acts{position:absolute;right:0;top:60px;flex-direction:column;margin:0}
#tools{left:8px;right:8px;top:auto;bottom:var(--lo);transform:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);overflow:hidden;padding:4px}
#tools button{width:auto;min-height:54px;font-size:10.5px;letter-spacing:-.01em}
.side{left:8px!important;right:8px;width:auto!important;top:auto;bottom:calc(var(--tb) + 4px);height:58dvh;max-height:none!important}#p-code{height:70dvh}#p-less,#p-chk{height:auto;max-height:46dvh!important}
#p-case{height:44dvh}.side.tall{height:calc(100dvh - var(--tb) - var(--st) - 72px)!important}
.side>header{touch-action:none;position:relative;padding-top:16px}.side>header::before{content:"";position:absolute;left:50%;top:6px;width:40px;height:4px;margin-left:-20px;border-radius:2px;background:var(--line)}
.side.mini{height:auto!important}.side.mini>:not(header):not(.tabs){display:none!important}
#prop{left:8px;right:8px;width:auto;bottom:calc(var(--tb) + 4px);max-height:42dvh}#how{scroll-margin-top:48px}#prop:has(#how.open){max-height:62dvh}#hud{bottom:calc(var(--tb) + 4px);width:calc(100vw - 16px)}
#toasts{left:8px;transform:none;top:calc(68px + var(--st));width:calc(100vw - 80px)}}
@media ${P}{#exs{grid-template-columns:1fr 1fr;gap:8px}.ex div{padding:8px 10px 11px}.ex b{font-size:15px;line-height:1.2}.ex span{font-size:13px;line-height:1.3;display:block;margin-top:3px}dialog .body{padding:0 14px 18px}}
@media ${L}{
#top{top:calc(6px + var(--st));left:calc(66px + var(--sl));right:calc(8px + var(--sr));gap:6px}
#bar{padding:3px}#bar button{min-height:40px;padding:0 9px;font-size:14px}#run{min-height:46px;width:52px;padding:0;justify-content:center}
#acts{padding:3px;flex-wrap:wrap;max-width:132px}#acts .ic{width:42px;height:40px}
#tools{left:calc(6px + var(--sl));top:calc(6px + var(--st));bottom:max(6px,calc(var(--sb) - 8px));transform:none;grid-auto-rows:minmax(0,1fr);padding:3px}
#tools button{width:48px;min-height:0;font-size:0;gap:0}
.side{top:calc(58px + var(--st));bottom:max(6px,calc(var(--sb) - 8px));width:min(330px,46vw)}#p-parts,#p-case{left:calc(66px + var(--sl))!important}#p-case{width:min(330px,46vw)!important}#p-code,#p-less,#p-chk{right:calc(8px + var(--sr))}#p-code{width:min(460px,56vw)}#p-less,#p-chk{max-height:calc(100dvh - 66px)}
#prop{width:270px;right:calc(8px + var(--sr));bottom:max(6px,calc(var(--sb) - 8px));max-height:calc(100dvh - 66px)}#hud{bottom:max(6px,calc(var(--sb) - 8px))}#toasts{top:calc(58px + var(--st))}#inst{bottom:8px}}
html.kb-on #tools,html.kb-on #acts{display:none}
html.kb-on .side:focus-within{top:calc(var(--vt) + var(--st) + 6px)!important;bottom:calc(var(--kb) + 6px)!important;height:auto!important;max-height:none!important}html.kb-on #prop:focus-within{bottom:calc(var(--kb) + 6px)}
@media ${P},${L}{html.kb-on:has(.side:focus-within) #top{display:none}}` }));

  /* дотики: сторінка не виділяється, не масштабується й не «гумкає» */
  const cv = $('#view'), edit = t => t && t.closest && t.closest('input,textarea,select');
  cv.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); if (edit(document.activeElement)) document.activeElement.blur(); }, { passive: false });
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  document.addEventListener('selectstart', e => { const n = e.target.nodeType === 3 ? e.target.parentElement : e.target; if (!(edit(n) || n && n.closest && n.closest('#out,#err,.cd'))) e.preventDefault(); });
  document.addEventListener('contextmenu', e => { if (matchMedia('(pointer:coarse)').matches && !edit(e.target)) e.preventDefault(); });

  /* решта кнопок ховається під «…» */
  const acts = $('#acts'), more = Object.assign(document.createElement('button'), { className: 'ic', id: 'more', type: 'button', innerHTML: '<svg class="i" viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/></svg>' });
  more.setAttribute('aria-label', 'Ще'); more.setAttribute('aria-expanded', 'false'); [...acts.children].forEach(b => { if (!/^(undo|redo)$/.test(b.id)) b.classList.add('m'); }); $('#redo').after(more);
  const open = v => { acts.classList.toggle('open', v); more.setAttribute('aria-expanded', v); }; more.onclick = () => open(!acts.classList.contains('open')); document.addEventListener('pointerdown', e => { if (!acts.contains(e.target)) open(false); });

  /* шторки: потягнути заголовок угору чи вниз */
  document.addEventListener('touchstart', e => { if (e.cancelable && e.target.closest('.side>header') && !e.target.closest('button,select,input') && matchMedia(P).matches) e.preventDefault(); }, { passive: false }); // інакше після різкого руху браузер ковтає наступний дотик
  let sw = null; const aim = () => { const b = G.bench; if (b && b.ws.on) b.ws.aim(); };
  document.addEventListener('pointerdown', e => { const h = e.target.closest('.side>header'); sw = h && matchMedia(P).matches && !e.target.closest('button,select,input') ? { p: h.parentElement, y: e.clientY } : null; });
  document.addEventListener('pointerup', e => {
    if (!sw) return; const { p, y } = sw, d = e.clientY - y, m = p.classList.contains('mini'), t = p.classList.contains('tall'); sw = null;
    if (d > 36) { if (t) p.classList.remove('tall'); else if (p.id === 'p-case') p.classList.add('mini'); else { const x = p.querySelector('[data-close]'); if (x) x.click(); } } else if (d < -36 || Math.abs(d) < 8) { if (m) p.classList.remove('mini'); else if (d < -36) p.classList.add('tall'); else return; } else return; aim();
  });
  document.addEventListener('pointercancel', () => { sw = null; });
  document.addEventListener('click', e => { if (e.target.closest('#p-case .tabs button')) $('#p-case').classList.remove('mini'); }, true);

  /* клавіатура не закриває поле, у якому пишуть */
  const vv = G.visualViewport, root = document.documentElement; if (vv) { const f = () => { const k = Math.max(0, innerHeight - vv.height - vv.offsetTop), on = innerHeight - vv.height > 120 && !!edit(document.activeElement) && vv.scale < 1.05; root.classList.toggle('kb-on', on); root.style.setProperty('--kb', k + 'px'); root.style.setProperty('--vt', vv.offsetTop + 'px'); if (!on && (scrollX || scrollY)) scrollTo(0, 0); }; vv.addEventListener('resize', f); vv.addEventListener('scroll', f); document.addEventListener('focusout', () => setTimeout(f, 80)); }

  /* лупа: показує місце, яке закриває палець */
  let lens = null, at = null; const S = 124, Z = 2.1;
  const Phone = {
    small: () => innerWidth <= 720 && innerHeight > 500,
    lens(e) { at = e && e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null; if (!at && lens) lens.hidden = true; return !!at; },
    get lensOn() { return !!at; },
    after(c) { // одразу після кадру, поки він ще в буфері
      if (!at) return; if (!lens) { lens = document.createElement('canvas'); lens.id = 'lens'; lens.width = lens.height = S * 2; document.body.append(lens); } lens.hidden = false; const up = at.y > S + 96, x = Math.max(6, Math.min(innerWidth - S - 6, up ? at.x - S / 2 : at.x < innerWidth / 2 ? at.x + 60 : at.x - S - 60)), y = up ? at.y - S - 44 : Math.max(6, at.y - S / 2); lens.style.left = x + 'px'; lens.style.top = y + 'px';
      const g = lens.getContext('2d'), k = c.width / innerWidth, w = S / Z; g.fillStyle = '#12233f'; g.fillRect(0, 0, S * 2, S * 2); g.drawImage(c, (at.x - w / 2) * k, (at.y - w / 2) * k, w * k, w * k, 0, 0, S * 2, S * 2); g.strokeStyle = '#f3c93a'; g.lineWidth = 3; g.beginPath(); for (const [a, b, p, q] of [[-26, 0, -10, 0], [10, 0, 26, 0], [0, -26, 0, -10], [0, 10, 0, 26]]) { g.moveTo(S + a, S + b); g.lineTo(S + p, S + q); } g.stroke();
    },
    buzz(n) { try { if (navigator.vibrate) navigator.vibrate(n); } catch { } },
    async awake(on) { try { if (on && navigator.wakeLock && !Phone.wl) { Phone.wl = await navigator.wakeLock.request('screen'); Phone.wl.addEventListener('release', () => { Phone.wl = null; }); } else if (!on && Phone.wl) await Phone.wl.release(); } catch { } }
  };
  G.Phone = Phone;

  /* встановлення на екран */
  const alone = matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches || navigator.standalone === true; if (alone || !document.querySelector('link[rel=manifest]')) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1; let ask = null, card = null; const seen = v => { try { return v ? localStorage.setItem('voltyk.inst', '1') : localStorage.getItem('voltyk.inst'); } catch { return '1'; } };
  const how = () => ios ? 'У Safari натисніть «Поділитися» (квадрат зі стрілкою, він може бути в меню «•••»), а тоді «На початковий екран».' : 'Відкрийте меню браузера й оберіть «Встановити застосунок» або «Додати на головний екран».';
  function show(full) { if (card) card.remove(); card = document.createElement('section'); card.id = 'inst'; card.className = 'pan'; card.setAttribute('aria-label', 'Встановлення'); card.innerHTML = `<b>Вольтик на весь екран</b><span>${full ? how() : 'Додайте його на головний екран: відкриватиметься без рядка браузера, як гра, і працюватиме без інтернету.'}</span>${full ? '<p class="note" style="margin-top:8px">Схеми з браузера туди самі не перейдуть. Увійдіть в акаунт в обох місцях, і вони будуть спільні.</p>' : ''}<div class="row"><button class="btn main" data-y>${full ? 'Зрозуміло' : ask ? 'Встановити' : 'Як це зробити'}</button>${full ? '' : '<button class="btn" data-n>Не зараз</button>'}</div>`; document.body.append(card);
    card.onclick = e => { if (e.target.closest('[data-n]') || full && e.target.closest('[data-y]')) { seen(1); card.remove(); card = null; } else if (e.target.closest('[data-y]')) go(); }; }
  async function go() { seen(1); if (ask) { const a = ask; ask = null; if (card) card.remove(); card = null; a.prompt(); } else show(true); }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; }); addEventListener('appinstalled', () => { seen(1); if (card) card.remove(); });
  const w = $('#where'); if (w) { const h = document.createElement('div'); h.innerHTML = '<h3 class="sec">Застосунок</h3><p class="note">На телефоні й комп’ютері Вольтик можна поставити як застосунок: на весь екран і без інтернету.</p><button class="btn" style="margin-top:8px">Встановити</button>'; h.querySelector('button').onclick = () => { const d = $('#lib'); if (d && d.open) d.close(); go(); }; $('#lib .body').append(h); }
  if (matchMedia('(pointer:coarse)').matches && !seen()) setTimeout(() => { if (!card) show(false); }, 6000);
})(globalThis);
