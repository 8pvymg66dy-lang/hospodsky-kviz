// Drobné stavebnice rozhraní. Text jde vždy přes textContent, takže název týmu nemůže vložit HTML.
export const $ = (s, k = document) => k.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';

function prvek(e, a, deti) {
  for (const [k, v] of Object.entries(a || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'selected') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...deti.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
export const h = (tag, a, ...d) => prvek(document.createElement(tag), a, d);
export const s = (tag, a, ...d) => prvek(document.createElementNS(NS, tag), a, d);

export const sklon = (n, a, b, c) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;
export const bodu = (n) => (n < 0 ? '−' : '') + sklon(Math.abs(n), 'bod', 'body', 'bodů');
export const tymu = (n) => sklon(n, 'tým', 'týmy', 'týmů');
export const cas = (ms) => { const v = Math.ceil(ms / 1000); return v >= 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : String(v); };
export const cisloCz = (n) => (typeof n === 'number' && Math.abs(n) >= 10000 ? n.toLocaleString('cs-CZ') : String(n).replace('.', ','));

/** Čárky na účtu: po pěti, pátá přeškrtne čtyři. */
/** Peníze a radost jednoho Jardy na pár slov. */
export const jmeni = (z) => z.u + z.a + z.b;
export const penizky = (n, mena = 'Kč') => `${Math.round(n).toLocaleString('cs-CZ')} ${mena}`;
export function carky(n, max = 30) {
  const k = Math.min(Math.max(n, 0), max), skupin = Math.max(1, Math.ceil(k / 5));
  const g = s('svg', { class: 'carky', viewBox: `0 0 ${skupin * 34} 26`, 'aria-hidden': 'true' });
  for (let i = 0; i < k; i++) {
    const x = Math.floor(i / 5) * 34, j = i % 5, r = ((i * 7919) % 5) - 2;
    g.append(j < 4 ? s('path', { d: `M${x + 5 + j * 6 + r * 0.3} ${3 + r * 0.4} l${-1 - r * 0.3} ${20 - r * 0.3}` }) : s('path', { d: `M${x + 0.5} ${19 + r * 0.5} l27 ${-12 + r * 0.6}` }));
  }
  return g;
}

/** Odpočet jako půllitr, ze kterého ubývá pivo. */
export function pullitr() {
  const pivo = s('rect', { class: 'pivo', x: 14, y: 22, width: 72, height: 104 }), pena = s('rect', { class: 'pena', x: 14, y: 14, width: 72, height: 14, rx: 6 });
  const el = h('div', { class: 'pullitr', role: 'timer' },
    s('svg', { viewBox: '0 0 124 140', 'aria-hidden': 'true' },
      s('defs', {}, s('clipPath', { id: 'sklo' }, s('path', { d: 'M14 10 H86 L82 124 Q82 128 78 128 H22 Q18 128 18 124 Z' }))),
      s('g', { 'clip-path': 'url(#sklo)' }, s('rect', { class: 'dno', x: 0, y: 0, width: 124, height: 140 }), pivo, pena),
      s('path', { class: 'ucho', d: 'M85 34 H102 Q114 34 114 48 V82 Q114 98 100 98 H83' }),
      s('path', { class: 'sklo', d: 'M12 8 H88 L84 125 Q84 131 78 131 H22 Q16 131 16 125 Z' })), h('b', {}));
  let do_ = 0, celkem = 1, posl = null;
  const tik = () => {
    const z = Math.max(0, do_ - Date.now()), y = 104 * (1 - Math.min(1, z / celkem));
    pivo.setAttribute('transform', `translate(0 ${y})`); pena.setAttribute('transform', `translate(0 ${y})`);
    const t = cas(z);
    if (t !== posl) { posl = t; $('b', el).textContent = t; el.classList.toggle('dochazi', z < 6000); el.dispatchEvent(new CustomEvent('vterina', { detail: Math.ceil(z / 1000) })); }
  };
  const iv = setInterval(() => (el.isConnected || !posl ? tik() : clearInterval(iv)), 100);
  el.nastav = (zbyva, c) => { do_ = Date.now() + zbyva; celkem = c; tik(); };
  return el;
}

export function qr(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
  return s('svg', { class: 'qr', viewBox: `0 0 ${n + 6} ${n + 6}`, role: 'img', 'aria-label': 'QR kód', 'shape-rendering': 'crispEdges' },
    s('rect', { width: n + 6, height: n + 6, fill: '#fff' }), s('path', { d, fill: '#000' }));
}

// Do odkazů patří jen přepínač dema a vývojový uzel, ne ostatní parametry stránky.
const parametry = () => { const p = new URLSearchParams(); for (const k of ['demo', 'uzel']) { const v = new URLSearchParams(location.search).get(k); if (v) p.set(k, v); } return p.size ? '?' + p : ''; };
export const adresa = (stranka, kotva) => new URL(stranka, location.href.split(/[?#]/)[0]).href.replace(/index\.html$/, '') + parametry() + '#' + kotva;
export const DEMO = new URLSearchParams(location.search).get('demo') === '1';

export function bdeni() { // displej během hry nezhasne
  const chci = async () => { try { if (!document.hidden) await navigator.wakeLock?.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', chci); document.addEventListener('click', chci, { once: true }); chci();
}

export function hlaska(text, zle) {
  let k = $('#hlasky'); if (!k) document.body.append((k = h('div', { id: 'hlasky', 'aria-live': 'polite' })));
  const e = h('div', { class: zle ? 'zle' : '' }, text); k.append(e); setTimeout(() => e.remove(), zle ? 7000 : 3000);
}

/** Tlačítko pro nevratné věci: první klepnutí se zeptá, druhé potvrdí. */
export function jistota(popis, otazka, akce, a = {}) {
  let c; const b = h('button', { type: 'button', ...a, onclick: () => {
    if (b.dataset.ano) { clearTimeout(c); delete b.dataset.ano; b.textContent = popis; akce(); } else { b.dataset.ano = 1; b.textContent = otazka; c = setTimeout(() => { delete b.dataset.ano; b.textContent = popis; }, 3500); }
  } }, popis); return b;
}
export const kopiruj = async (t) => { try { await navigator.clipboard.writeText(t); hlaska('Zkopírováno'); } catch { prompt('Zkopíruj ručně:', t); } };
