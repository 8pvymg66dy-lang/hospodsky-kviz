import { klient, cistyKod, povoleny } from './spojeni.js?v=2.3.1';
import { panel } from './panel.js?v=2.3.1';
import { h, $, bdeni, DEMO } from './ui.js?v=2.3.1';

const [k, token] = location.hash.slice(1).split('.'), kod = cistyKod(k), hlava = $('header'), el = $('.panel');
let K, M = null, spoj = {}, odmitnut = false, posledni = '';
const kresli = () => {
  hlava.replaceChildren(h('h2', {}, 'Moderátor'), h('span', { class: 'pravo stav ' + (!spoj.uzly ? 'ne' : spoj.hostitel ? '' : 'cast') }, !spoj.uzly ? 'Bez spojení' : spoj.hostitel ? 'Připojeno' : 'Správce neodpovídá'));
  if (odmitnut) return el.replaceChildren(h('p', {}, 'Tenhle odkaz už neplatí. Vyžádej si od správce nový QR kód.'));
  if (!M) return el.replaceChildren(h('p', {}, 'Čekám na správce. Panel správce musí být otevřený.'));
  const { zbyva, ...bez } = M.S, p = JSON.stringify([{ ...M, S: { ...bez, konec: Math.round((bez.konec || 0) / 3000) } }]);
  if (p !== posledni) { posledni = p; panel(el, M, (x) => K.posli({ t: 'povel', token, p: x })); }
};
if (kod.length !== 8 || !token || (!DEMO && !povoleny(kod))) el.replaceChildren(h('p', {}, 'Otevři stránku QR kódem pro moderátora ze správy.'));
else {
  kresli(); bdeni();
  K = await klient(kod, 'moderator', { takt: 5000, ahoj: () => ({ token }), zmena: (s) => { spoj = s; kresli(); }, prijem: (z) => {
    if (z.t === 'mod') { M = z.M; if (M.S.zbyva !== undefined) M.S.konec = Date.now() + M.S.zbyva; odmitnut = false; } else if (z.t === 'chyba') odmitnut = true; else return;
    kresli();
  } });
  // Když se povel cestou ztratí, tlačítko nesmí zůstat zamčené.
  setInterval(() => { const b = $('.hlavni:disabled'); if (b && M?.S.tymy.length) setTimeout(() => { if (b.isConnected) { posledni = ''; kresli(); } }, 2500); }, 1500);
}
