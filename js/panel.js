// Ovládání hry. Stejný panel používá správce i moderátor na telefonu.
import { h, pullitr, jistota, bodu } from './ui.js?v=2.2';

const FAZE = { lobby: 'Týmy se přihlašují', okruh: 'Úvod okruhu', otazka: 'Odpovídá se', stop: 'Odpovědi uzavřené', odhaleni: 'Správná odpověď je venku', kontrola: 'Procházíme odpovědi', tabulka: 'Průběžné pořadí', scitani: 'Sčítání', finale: 'Konec, vítěz vyhlášen' };
let otevrene = {};

export function panel(el, M, posli) {
  const S = M?.S;
  if (!S || S.faze === 'nic') return el.replaceChildren(h('p', {}, 'Hra ještě není připravená. Správce musí vybrat sadu otázek.'));
  const p = (co, x = {}) => posli({ co, poz: M.poz, ...x });
  const det = (k, nazev, ...d) => h('details', { open: otevrene[k], ontoggle: (e) => { otevrene[k] = e.target.open; } }, h('summary', {}, nazev), ...d);
  const ot = S.ot; let sklo;
  if (S.faze === 'otazka') { sklo = pullitr(); sklo.nastav(S.konec - Date.now(), S.celkem); }
  const od = S.tymy.filter((t) => t.od).length, ma = S.rozstrel ? S.rozstrel.length : S.tymy.length;
  const neodp = S.tymy.filter((t) => !t.od && (!S.rozstrel || S.rozstrel.includes(t.id))).map((t) => t.jm);
  el.replaceChildren(...[
    h('div', { class: 'ted' },
      h('p', { class: 'tlum' }, [S.pauza ? `Pauza: ${S.pauza.text}` : FAZE[S.faze], S.okruh && !S.rozstrel && `okruh ${S.okruh.i + 1}/${S.okruh.z}`, ot && (S.rozstrel ? 'rozstřel' : `otázka ${ot.i + 1}/${S.okruh.otazek}`)].filter(Boolean).join(', ')),
      h('div', { class: 'zadani' }, sklo, h('h2', {}, ot ? ot.text : S.okruh && S.faze === 'okruh' ? S.okruh.nazev : S.nazev)),
      !ot && S.faze === 'okruh' && S.okruh.pribeh && h('p', { class: 'pribeh' }, S.okruh.pribeh),
      ot?.kdy && !S.rozstrel && h('p', { class: 'kdy' }, ot.kdy),
      ot && h('div', { class: 'spravne' }, h('b', {}, M.spravne), M.poznamka && h('p', {}, 'Poznámka: ' + M.poznamka), M.vysvetleni && h('p', {}, M.vysvetleni)),
      ot && h('p', {}, `Odpovědělo ${od} z ${ma}.`, S.faze === 'otazka' && neodp.length > 0 && neodp.length <= 6 ? ` Čeká se na: ${neodp.join(', ')}.` : ''),
      S.faze === 'lobby' && h('p', {}, `Přihlášeno: ${S.tymy.length}`),
      M.pristi && h('p', { class: 'tlum' }, 'Další otázka: ' + M.pristi)),
    h('div', { class: 'spodek' },
      M.dalsi ? h('button', { class: 'hl hlavni', disabled: S.faze === 'lobby' && !S.tymy.length, onclick: (e) => { e.currentTarget.disabled = true; p('dalsi'); } }, M.dalsi) : h('p', {}, 'Hra skončila. Novou založí správce.'),
      h('div', { class: 'rada' }, h('button', { disabled: !M.zpet && !S.pauza, onclick: () => p('zpet') }, 'Krok zpět'),
        ['otazka', 'stop'].includes(S.faze) ? h('button', { onclick: () => p('cas') }, S.faze === 'stop' ? 'Otevřít na 15 s' : '+15 s') : h('button', { disabled: !!S.pauza, onclick: () => p('pauza', { text: 'Přestávka', minut: 10 }) }, 'Pauza 10 min'))),
    M.odpovedi && det('odp', `Odpovědi týmů (${M.odpovedi.length})`, h('ul', {}, M.odpovedi.map((a) => h('li', {}, h('span', { class: 'jm' }, a.jm), h('span', { class: a.ok ? 'ok' : '' }, a.v + (a.ok ? ' ✓' : '')), M.uznavani && h('button', { onclick: () => p('uznat', { klic: M.klic, text: a.v, ano: !a.ok }) }, a.ok ? 'Neuznat' : 'Uznat'))))),
    det('tymy', `Týmy a body (${M.tymy.length})`, h('ul', {}, M.tymy.map((t) => h('li', {}, h('span', { class: 'jm' }, t.jm, h('br', {}), h('small', { class: 'tlum' }, `PIN ${t.pin}${t.zolik !== null ? `, žolík ${t.zolik + 1}. okruh` : ''}${t.uprava ? `, ručně ${t.uprava > 0 ? '+' : ''}${t.uprava}` : ''}`)), h('b', {}, bodu(t.b)), h('button', { 'aria-label': `Ubrat bod: ${t.jm}`, onclick: () => p('uprav', { tym: t.id, o: -1 }) }, '−'), h('button', { 'aria-label': `Přidat bod: ${t.jm}`, onclick: () => p('uprav', { tym: t.id, o: 1 }) }, '+'), jistota('Vyřadit', 'Opravdu?', () => p('vyhodit', { tym: t.id }), { class: 'tichy' })))))].filter(Boolean));
}
