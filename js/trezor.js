// Trezor správce: otázky, klíče ke hře i rozehraná hra leží v prohlížeči zašifrované heslem.
// Bez hesla je nepřečte ani ten, kdo si sedne k počítači. Heslo se nikam neposílá a nejde obnovit.
import { h, $, jistota, hlaska } from './ui.js?v=2.3.1';

const S = crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder(), POLOZKY = ['klice', 'sady', 'vestavene', 'nastaveni', 'hra', 'hra.sada'], IT = 600000;
const b64 = (u) => { u = new Uint8Array(u); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const z64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const surovy = async (heslo, sul, it) => new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sul, iterations: it }, await S.importKey('raw', enc.encode(heslo), 'PBKDF2', false, ['deriveBits']), 256));
const aes = (r) => S.importKey('raw', r, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function sifruj(k, text) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(text))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return b64(o); }
async function desifruj(k, s) { const u = z64(s); return dec.decode(await S.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, k, u.subarray(12))); }

const H = 'kviz.trezor', T = (k) => 'kviz.t.' + k, RELACE = 'kviz.odemceno';
const hlavicka = () => { try { return JSON.parse(localStorage.getItem(H)); } catch { return null; } };
const plno = () => { hlaska('Prohlížeč už nemá místo. Zmenši obrázky nebo smaž starou sadu.', true); return false; };

/** Demo má vlastní oddělené úložiště bez hesla, k ostrým datům se nedostane. */
export function demoTrezor() {
  const P = 'kviz.demo.';
  return { cti: (k, v) => { try { return JSON.parse(localStorage.getItem(P + k)) ?? v; } catch { return v; } }, uloz: async (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch { return plno(); } } };
}

async function zaloz(heslo, data) {
  const sul = crypto.getRandomValues(new Uint8Array(16)), r = await surovy(heslo, sul, IT), k = await aes(r), nove = {};
  for (const [n, v] of Object.entries(data)) nove[T(n)] = await sifruj(k, JSON.stringify(v));
  nove[H] = JSON.stringify({ v: 1, sul: b64(sul), it: IT, test: await sifruj(k, 'ok') });
  for (const [n, v] of Object.entries(nove)) localStorage.setItem(n, v);
  sessionStorage.setItem(RELACE, b64(r));
  return k;
}
async function zkus(r) { try { const k = await aes(r); return (await desifruj(k, hlavicka().test)) === 'ok' ? k : null; } catch { return null; } }

async function otevreny(k) {
  const data = {};
  for (const n of POLOZKY) { const s = localStorage.getItem(T(n)); if (s) try { data[n] = JSON.parse(await desifruj(k, s)); } catch {} }
  let rada = Promise.resolve(true);
  return {
    cti: (n, v) => data[n] ?? v,
    uloz: (n, v) => { const text = JSON.stringify(v); return (rada = rada.then(async () => { const s = await sifruj(k, text); try { localStorage.setItem(T(n), s); return true; } catch { return plno(); } })); },
    zamkni: async () => { await rada; sessionStorage.removeItem(RELACE); location.reload(); },
    zmenHeslo: async (stare, nove) => {
      const x = hlavicka(); if (!(await zkus(await surovy(stare, z64(x.sul), x.it)))) return false;
      await rada; const d = {};
      for (const n of POLOZKY) { const s = localStorage.getItem(T(n)); if (s) d[n] = JSON.parse(await desifruj(k, s)); }
      await zaloz(nove, d); location.reload(); return true;
    },
    zaloha: async () => { await rada; return JSON.stringify({ zalohaKvizu: 1, trezor: hlavicka(), data: Object.fromEntries(['klice', 'sady', 'vestavene', 'nastaveni'].map((n) => [n, localStorage.getItem(T(n))]).filter(([, v]) => v)) }); },
  };
}

function smazVse() { for (const n of POLOZKY) { localStorage.removeItem(T(n)); localStorage.removeItem('kviz.' + n); } localStorage.removeItem(H); sessionStorage.removeItem(RELACE); }

/** Tlačítko na obnovu ze zálohy. Přepíše vše, co je v tomto prohlížeči. */
export function obnova(a = {}) {
  const f = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async (e) => {
    try {
      const d = JSON.parse(await e.target.files[0].text()); if (!d.zalohaKvizu || !d.trezor?.sul || !d.trezor.test || !d.data?.klice) throw 0;
      smazVse(); for (const n of ['klice', 'sady', 'vestavene', 'nastaveni']) if (typeof d.data[n] === 'string') localStorage.setItem(T(n), d.data[n]);
      localStorage.setItem(H, JSON.stringify(d.trezor)); location.reload();
    } catch { hlaska('Tohle není záloha kvízu', true); e.target.value = ''; }
  } });
  return [hlavicka() ? jistota('Obnovit ze zálohy', 'Přepsat vše zde?', () => f.click(), { class: 'tichy', ...a }) : h('button', { type: 'button', class: 'tichy', onclick: () => f.click() }, 'Obnovit ze zálohy'), f];
}

const pole = (popis, auto) => h('input', { type: 'password', autocomplete: auto, 'aria-label': popis, placeholder: popis });
const ram = (...d) => h('div', { class: 'zamek' }, ...d);

/** Ukáže zámek a vrátí trezor, až když sedí heslo. */
export async function odemkni(kam, soukroma) {
  const r = sessionStorage.getItem(RELACE);
  if (hlavicka() && r) { const k = await zkus(z64(r)); if (k) return otevreny(k); }
  return new Promise((hotovo) => {
    if (hlavicka()) {
      const p = pole('Heslo', 'current-password'), b = h('button', { class: 'hl' }, 'Odemknout'); let pokusy = 0;
      kam.replaceChildren(ram(h('h1', {}, 'Správa je zamčená'), h('form', { onsubmit: async (e) => {
        e.preventDefault(); if (b.disabled) return; b.disabled = true; b.textContent = 'Ověřuji…';
        const x = hlavicka(), s = await surovy(p.value, z64(x.sul), x.it), k = await zkus(s);
        if (k) { sessionStorage.setItem(RELACE, b64(s)); return hotovo(await otevreny(k)); }
        hlaska('Heslo nesedí', true); p.value = ''; setTimeout(() => { b.disabled = false; b.textContent = 'Odemknout'; p.focus(); }, Math.min(30, 2 ** pokusy++) * 500);
      } }, p, b), h('p', { class: 'tlum' }, 'Jsi hráč? ', h('a', { href: 'index.html' }, 'Vstup do kvízu je tady.')),
        h('details', {}, h('summary', {}, 'Zapomenuté heslo'), h('p', {}, 'Heslo nejde obnovit. Můžeš nahrát zálohu, u které heslo znáš, nebo začít od nuly a přijít o sady uložené v tomto prohlížeči.'), h('div', { class: 'rada' }, obnova(), jistota('Začít od nuly', 'Smazat všechny sady?', () => { smazVse(); location.reload(); }, { class: 'tichy' })))));
      p.focus();
    } else if (soukroma && !localStorage.getItem('kviz.klice')) {
      kam.replaceChildren(ram(h('h1', {}, 'Tahle správa má majitele'), h('p', {}, 'Na tomto zařízení ji otevře jen soubor se zálohou a heslo.'), h('div', { class: 'rada' }, obnova()), h('p', { class: 'tlum' }, 'Jsi hráč? ', h('a', { href: 'index.html' }, 'Vstup do kvízu je tady.'), ' Chceš si kvíz jen prohlédnout? ', h('a', { href: 'demo.html' }, 'Zkus demo.'))));
    } else {
      const a = pole('Nové heslo, aspoň 8 znaků', 'new-password'), c = pole('Heslo ještě jednou', 'new-password'), b = h('button', { class: 'hl' }, 'Zamknout heslem a pokračovat');
      kam.replaceChildren(ram(h('h1', {}, 'Nastav heslo ke správě'), h('p', {}, 'Heslem se zašifrují otázky i ovládání hry v tomto prohlížeči. Ulož si ho do správce hesel, obnovit nejde.'), h('form', { onsubmit: async (e) => {
        e.preventDefault(); if (a.value.length < 8) return hlaska('Heslo musí mít aspoň 8 znaků', true); if (a.value !== c.value) return hlaska('Hesla se neshodují', true);
        b.disabled = true; const stare = {};
        for (const n of POLOZKY) try { const v = JSON.parse(localStorage.getItem('kviz.' + n)); if (v) stare[n] = v; } catch {}
        try { const k = await zaloz(a.value, stare); for (const n of POLOZKY) localStorage.removeItem('kviz.' + n); hotovo(await otevreny(k)); } catch { b.disabled = false; plno(); }
      } }, a, c, b), h('div', { class: 'rada' }, obnova())));
    }
  });
}
