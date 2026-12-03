(() => {
  if (window.__tpz) return; window.__tpz = true;
  const KOMA = 1200 / 53;
  const NATIVE = typeof window.TpzNative !== 'undefined' ? window.TpzNative : null;
  // depolama: Android uygulaması, Firefox eklentisi veya önizleme sayfası
  const store = window.__tpzStore || (NATIVE ? {
    get: async k => { try { return JSON.parse(NATIVE.get(k) || 'null') } catch (e) { return null } },
    set: async (k, v) => NATIVE.set(k, JSON.stringify(v))
  } : (typeof browser !== 'undefined' && browser.storage) ? {
    get: async k => (await browser.storage.local.get(k))[k] || null,
    set: async (k, v) => browser.storage.local.set({ [k]: v })
  } : {
    get: async k => { try { return JSON.parse(localStorage.getItem(k)) } catch (e) { return null } },
    set: async (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } }
  });
  const fresh = () => ({ semi: 0, cent: 0, spd: 100, a: null, b: null });
  let st = fresh(), vid = null, vidId = null, ctx = null, node = null, sp = null, open = false;
  const hooked = new WeakSet();

  // ---- ses zinciri ----
  const ratio = () => Math.pow(2, (st.semi + st.cent / 100) / 12);
  function workletURL() {
    if (window.__tpzWorkletURL) return window.__tpzWorkletURL;
    return browser.runtime.getURL('worklet.js');
  }
  async function hook() {
    if (!vid || hooked.has(vid)) return;
    try {
      ctx = ctx || new AudioContext({ latencyHint: 'playback' });
      const srcN = ctx.createMediaElementSource(vid); hooked.add(vid);
      if (!node && !sp) {
        try {
          await ctx.audioWorklet.addModule(workletURL());
          node = new AudioWorkletNode(ctx, 'tpz-shifter', { outputChannelCount: [2] });
        } catch (e) { // yedek yol: ana iş parçacığında işleme
          sp = ctx.createScriptProcessor(2048, 2, 2); const sh = [new TpzShifter(), new TpzShifter()];
          sp.onaudioprocess = ev => {
            const r = ratio(), ib = ev.inputBuffer, ob = ev.outputBuffer;
            for (let c = 0; c < 2; c++) {
              const x = ib.getChannelData(Math.min(c, ib.numberOfChannels - 1)), y = ob.getChannelData(c);
              if (Math.abs(r - 1) < 1e-6) y.set(x); else { sh[c].setRatio(r); sh[c].process(x, y) }
            }
          };
        }
      }
      const proc = node || sp; srcN.connect(proc); proc.connect(ctx.destination);
      sendRatio();
    } catch (e) { msg('Ses bağlanamadı: ' + e.message) }
  }
  function sendRatio() { if (node) node.port.postMessage({ ratio: ratio() }) }
  function applySpeed() {
    if (!vid) return; vid.preservesPitch = true; vid.mozPreservesPitch = true; vid.webkitPreservesPitch = true;
    const r = st.spd / 100; if (Math.abs(vid.playbackRate - r) > 1e-3) vid.playbackRate = r;
  }
  async function apply(save = true) {
    if ((st.semi || st.cent) && vid) await hook();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    sendRatio(); applySpeed(); render(); if (save) persist();
  }

  // ---- video başına ayar + parça listesi ----
  function currentId() {
    if (window.__tpzIdFn) return window.__tpzIdFn();
    const u = new URL(location.href);
    return u.searchParams.get('v') || (u.pathname.match(/\/shorts\/([\w-]{11})/) || [])[1] || null;
  }
  function title() {
    const t = (document.title || '').replace(/\s*-\s*YouTube.*$/, '').trim();
    return t && t !== 'YouTube' ? t : vidId;
  }
  async function persist() {
    if (!vidId) return;
    await store.set('v:' + vidId, st);
    const changed = st.semi || st.cent || st.spd !== 100 || st.a != null;
    const list = (await store.get('list')) || [];
    const i = list.findIndex(x => x.id === vidId);
    if (changed) {
      const item = { id: vidId, title: title(), semi: st.semi, cent: st.cent, spd: st.spd, t: Date.now() };
      if (i >= 0) list.splice(i, 1); list.unshift(item);
      await store.set('list', list.slice(0, 300));
    } else if (i >= 0) { list[i] = Object.assign(list[i], { semi: 0, cent: 0, spd: 100 }); await store.set('list', list) }
  }
  async function loadFor(id) {
    vidId = id; st = fresh();
    if (id) { const r = await store.get('v:' + id); if (r) st = Object.assign(st, r) }
    apply(false);
  }

  // ---- panel (innerHTML kullanılmadan kurulur) ----
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const k in props || {}) { if (k === 'class') e.className = props[k]; else if (k.startsWith('data-')) e.setAttribute(k, props[k]); else e[k] = props[k] }
    kids.forEach(c => e.append(c)); return e;
  }
  const host = document.createElement('div');
  host.style.cssText = window.__tpzHostCss || 'position:fixed;right:12px;bottom:84px;z-index:2147483647';
  const root = host.attachShadow({ mode: 'open' });
  const css = document.createElement('style');
  css.textContent = `*{box-sizing:border-box;font-family:system-ui,sans-serif}
  .fab{width:54px;height:54px;border-radius:50%;border:0;background:#0b857c;color:#fff;font:700 16px system-ui;box-shadow:0 4px 14px #0006;cursor:pointer}
  .fab.on{background:#e8603c}
  .p{width:min(330px,calc(100vw - 24px));max-height:calc(100vh - 160px);overflow:auto;background:#121b1a;color:#e4efec;border-radius:16px;padding:14px;box-shadow:0 8px 30px #000a;margin-bottom:10px}
  .hd{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px}
  .hd b{font-size:16px;flex:1}.x{background:none;border:0;color:#93a5a1;font-size:24px;width:44px;height:44px}
  .big{font:800 44px/1 system-ui;color:#3fd0c2;text-align:center;font-variant-numeric:tabular-nums}
  .cap{text-align:center;color:#93a5a1;font-size:13px;margin:2px 0 10px}
  .r{display:flex;gap:6px;margin:6px 0}.r button{flex:1}
  button.b{min-height:44px;border-radius:10px;border:1px solid #2c3b37;background:#1a2725;color:#e4efec;font:600 15px system-ui}
  button.b.on{border-color:#ff8a63;color:#ff8a63}
  .l{display:flex;justify-content:space-between;font-size:13px;color:#93a5a1;margin-top:8px}.l b{color:#e4efec}
  input[type=range]{width:100%;height:36px;accent-color:#3fd0c2}
  .m{font-size:12px;color:#ff8a63;min-height:14px;margin-top:4px}
  hr{border:0;border-top:1px solid #26332f;margin:10px 0}`;
  const E = {};
  const btn = (txt, props) => h('button', Object.assign({ class: 'b', type: 'button', textContent: txt }, props || {}));
  E.sv = h('div', { class: 'big', textContent: '0' }); E.sc = h('div', { class: 'cap' });
  E.cv = h('b'); E.c = h('input', { type: 'range', min: -50, max: 50, step: 1, value: 0 });
  E.vv = h('b'); E.v = h('input', { type: 'range', min: 50, max: 150, step: 5, value: 100 });
  E.A = btn('A'); E.B = btn('B'); E.L = btn('Döngü sil'); E.R = btn('Hepsini sıfırla'); E.m = h('div', { class: 'm' });
  E.x = h('button', { class: 'x', type: 'button', textContent: '×', ariaLabel: 'Kapat' });
  const head = h('div', { class: 'hd' }, h('b', { textContent: 'Transpoze' }));
  if (NATIVE) head.append(btn('Listem', { onclick: () => NATIVE.home() }));
  head.append(E.x);
  E.p = h('div', { class: 'p', hidden: true },
    head, E.sv, E.sc,
    h('div', { class: 'r' }, ...[-12, -1, 1, 12].map(s => btn(s > 0 ? '+' + s : '−' + -s, { 'data-s': s }))),
    h('div', { class: 'l' }, h('span', { textContent: 'İnce ayar' }), E.cv), E.c,
    h('div', { class: 'r' }, btn('−1 koma', { 'data-k': -1 }), btn('+1 koma', { 'data-k': 1 })),
    h('hr'),
    h('div', { class: 'l' }, h('span', { textContent: 'Hız (perde değişmeden)' }), E.vv), E.v,
    h('div', { class: 'r' }, ...[75, 90, 100].map(v => btn('%' + v, { 'data-v': v }))),
    h('hr'),
    h('div', { class: 'r' }, E.A, E.B, E.L), h('div', { class: 'r' }, E.R), E.m);
  E.f = h('button', { class: 'fab', type: 'button', textContent: '♪', ariaLabel: 'Transpoze paneli' });
  root.append(css, E.p, h('div', { style: 'text-align:right' }, E.f));

  const sg = v => (v > 0 ? '+' : '') + v;
  const fmt = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  function msg(t) { E.m.textContent = t }
  function render() {
    E.sv.textContent = sg(st.semi); E.sc.textContent = 'yarım ses · ' + sg(st.cent) + ' sent';
    E.cv.textContent = sg(st.cent) + ' sent'; E.c.value = st.cent;
    E.vv.textContent = '%' + st.spd; E.v.value = st.spd;
    E.A.classList.toggle('on', st.a != null); E.B.classList.toggle('on', st.b != null);
    E.A.textContent = st.a != null ? 'A ' + fmt(st.a) : 'A'; E.B.textContent = st.b != null ? 'B ' + fmt(st.b) : 'B';
    const changed = st.semi || st.cent || st.spd !== 100;
    E.f.textContent = changed ? sg(st.semi) : '♪'; E.f.classList.toggle('on', !!changed);
  }
  E.f.onclick = () => { open = !open; E.p.hidden = !open; if (ctx && ctx.state === 'suspended') ctx.resume() };
  E.x.onclick = () => { open = false; E.p.hidden = true };
  root.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { st.semi = Math.max(-24, Math.min(24, st.semi + +b.dataset.s)); apply() });
  root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    let c = st.cent + Math.round(+b.dataset.k * KOMA);
    while (c > 50) { c -= 100; st.semi++ } while (c < -50) { c += 100; st.semi-- } st.cent = c; apply();
  });
  E.c.oninput = e => { st.cent = +e.target.value; apply() };
  E.v.oninput = e => { st.spd = +e.target.value; apply() };
  root.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { st.spd = +b.dataset.v; apply() });
  E.A.onclick = () => { if (!vid) return; st.a = vid.currentTime; st.b = null; apply() };
  E.B.onclick = () => { if (!vid || st.a == null || vid.currentTime <= st.a + 0.2) return msg('Önce A, sonra daha ileride B'); st.b = vid.currentTime; vid.currentTime = st.a; msg(''); apply() };
  E.L.onclick = () => { st.a = st.b = null; apply() };
  E.R.onclick = () => { st = fresh(); apply() };
  ['keydown', 'keyup', 'keypress'].forEach(t => host.addEventListener(t, e => e.stopPropagation()));
  const mount = () => (window.__tpzMount && window.__tpzMount()) || document.documentElement;
  mount().appendChild(host);
  render();

  // ---- izleme: video değişimi, döngü, YouTube'un hız sıfırlaması ----
  setInterval(() => {
    const v = document.querySelector('video');
    if (v !== vid) {
      vid = v;
      if (vid) {
        vid.addEventListener('ratechange', () => setTimeout(applySpeed, 0));
        vid.addEventListener('play', () => { if (ctx && ctx.state === 'suspended') ctx.resume(); applySpeed() });
        if (st.semi || st.cent) hook();
      }
    }
    const id = currentId(); if (id !== vidId) loadFor(id);
    if (!mount().contains(host)) mount().appendChild(host);
  }, 700);
  setInterval(() => {
    if (vid && st.a != null && st.b != null && (vid.currentTime >= st.b || vid.currentTime < st.a - 0.5)) vid.currentTime = st.a;
  }, 40);
})();
