import { hostitel, noveKlice, peknyKod, kodSpravce, povoleny } from './spojeni.js?v=2.5';
import * as J from './jadro.js?v=2.5';
import { importuj, zkontroluj, prazdnaSada, prazdnaOtazka, pocetOtazek, ZADANI_AI } from './sady.js?v=2.5';
import { panel } from './panel.js?v=2.5';
import { odemkni, demoTrezor, obnova } from './trezor.js?v=2.5';
import { POVOLENE_KODY } from '../config.js?v=2.5';
import { h, $, qr, adresa, bdeni, hlaska, jistota, kopiruj, tymu, sklon, DEMO } from './ui.js?v=2.5';

// ---------- uložené věci (jen v tomto prohlížeči, zašifrované heslem) ----------
const VERZE = new URL(import.meta.url).searchParams.get('v') || '';
const trezor = DEMO ? demoTrezor() : await odemkni($('#obsah'), POVOLENE_KODY.length > 0);
const { cti, uloz } = trezor;
let sady = cti('sady', null), nast = { ...J.VYCHOZI_NASTAVENI, ...cti('nastaveni', {}) }, klice = cti('klice', null);
let G = cti('hra', null); if (G) { G.sada = cti('hra.sada', null); if (!G.sada) G = null; }
let H, zalozka = G ? 'hra' : 'sady', upravuji = null, platna = {}, moderatori = {}, naposled = {}, posledniStav = 0, odeslanyObr = null;

// Vestavěné sady se přidají jednou. Kdo si některou smaže, tomu se nevrátí, ale nové sady dostane i stará správa.
{
  const VESTAVENE = DEMO ? ['demo', 'jarda@3'] : ['demo', 'ukazka', 'jarda@3'];
  const mam = sady ? cti('vestavene', ['demo', 'ukazka']) : [], nove = VESTAVENE.filter((n) => !mam.includes(n));
  sady ||= [];
  // Číslo za zavináčem je vydání sady. Starší vydání ve správě zůstane jako kopie, v demu se nahradí i s rozehranou hrou.
  for (const n of nove) try {
    const id = n.split('@')[0], nova = { ...zkontroluj(await (await fetch(`sady/${id}.json?v=${VERZE}`)).json()), id }, stara = sady.find((s) => s.id === id);
    if (stara && n !== id) {
      if (DEMO) { sady = sady.filter((s) => s !== stara); if (G?.sada.id === id) G = null; }
      else { stara.id = Math.random().toString(36).slice(2, 10); stara.nazev = `${stara.nazev} (starší verze)`.slice(0, 80); }
    }
    if (!sady.some((s) => s.id === id)) sady.push(nova);
    mam.push(n);
  } catch {}
  if (nove.length) { await uloz('sady', sady); await uloz('vestavene', mam); }
}
if (!klice) uloz('klice', (klice = await noveKlice()));

const ulozHru = () => { if (G) { const { sada, ...x } = G; uloz('hra', x); } };

// ---------- vysílání ----------
let planS = null, planTed = 0;
const stavZprava = () => ({ t: 'stav', S: J.verejny(G, Date.now()) });
async function vysli() {
  planS = null; const cis = await H.vsem(stavZprava()); if (cis) posledniStav = cis;
  const k = G && ['otazka', 'stop', 'odhaleni', 'kontrola'].includes(G.faze) ? J.klic(G) : null;
  if (k && J.otazka(G).obrazek && odeslanyObr !== G.hra + k) { odeslanyObr = G.hra + k; H.vsem({ t: 'obr', k, data: J.otazka(G).obrazek }); }
  const ted = Date.now(); for (const [c, kdy] of Object.entries(moderatori)) if (ted - kdy < 20000) posliMod(c);
}
const posliMod = (c) => H.jednomu(c, { t: 'mod', M: J.moderatorsky(G, Date.now()) });
/** Změna kroku jde ven hned, došlé odpovědi se sdružují, ať mobily zbytečně nestahují. */
function zmena(hned = true) {
  ulozHru(); kresliHru();
  const kdy = Date.now() + (hned ? 0 : 500);
  if (planS && planTed <= kdy) return;
  clearTimeout(planS); planTed = kdy; planS = setTimeout(vysli, Math.max(0, kdy - Date.now()));
}
const osobni = (cid, tym, k) => { const t = G.tymy[tym], kk = k || (G.faze !== 'lobby' ? J.klic(G) : null), o = kk && G.odpovedi[kk]?.[tym]; H.jednomu(cid, { t: 'tym', tym: { id: tym, jm: t.jmeno, pin: t.pin, zolik: t.zolik }, odp: o ? { k: kk, v: o.v } : null }); };

function povel(p) { if (G && J.povel(G, p, Date.now())) zmena(); else vysli(); }

function prijem(cid, z) {
  const ted = Date.now(); if (cid) naposled[cid] = ted;
  if (z.t === 'stav?') { if (!planS) planS = setTimeout(vysli, 150), planTed = ted + 150; return; }
  if (z.t === 'obr?') { if (G && z.k === J.klic(G) && ted - (prijem.obr || 0) > 3000 && G.faze !== 'lobby' && G.faze !== 'okruh') { prijem.obr = ted; odeslanyObr = null; vysli(); } return; }
  if (z.t === 'ahoj') {
    if (z.role === 'platno') {
      if (!platna[cid]) { const obs = Object.values(platna).map((p) => p.cislo); let n = 1; while (obs.includes(n)) n++; platna[cid] = { cislo: n, pohled: 'auto' }; }
      if (!platna[cid].kdy || ted - platna[cid].kdy > 12000) setTimeout(kresliOdkazy);
      platna[cid].kdy = ted; H.jednomu(cid, { t: 'platno', ...platna[cid] });
    } else if (z.role === 'moderator') {
      if (z.token !== klice.token) return H.jednomu(cid, { t: 'chyba', chyba: 'token' });
      moderatori[cid] = ted; posliMod(cid);
    } else if (G) { const t = J.tymKlienta(G, cid); if (t) osobni(cid, t); }
    return;
  }
  if (z.t === 'povel') { if (z.token === klice.token && z.p && typeof z.p === 'object') povel(z.p); return; }
  if (!G) return;
  if (z.t === 'prihlas') {
    const r = J.prihlas(G, cid, z.jm, z.pin);
    if (r.chyba) return H.jednomu(cid, { t: 'chyba', chyba: r.chyba });
    osobni(cid, r.id); return zmena();
  }
  const tym = J.tymKlienta(G, cid); if (!tym) return;
  if (z.t === 'odpoved' && J.odpovez(G, tym, z.k, z.v, ted)) { osobni(cid, tym, z.k); zmena(false); }
  if (z.t === 'zolik' && J.vsadZolika(G, tym)) { osobni(cid, tym); zmena(); }
}

// ---------- vzhled ----------
const obsah = $('#obsah'), hlavicka = $('.spravce > header'), listy = $('.zalozky');
function kresliHlavu() {
  const n = H?.rozvod.pocet || 0, c = H?.rozvod.uzly.length || 3;
  hlavicka.replaceChildren(h('h1', {}, 'Hospodský kvíz'), h('span', { class: 'stav ' + (!n ? 'ne' : n < Math.min(2, c) ? 'cast' : '') }, n ? `Spojeno přes ${n} z ${c} uzlů` : 'Připojuji se'), H && h('span', { class: 'pravo' }, DEMO ? 'Demo, kód ' : 'Kód ', h('b', {}, peknyKod(H.kod))), !DEMO && h('button', { class: 'tichy', onclick: trezor.zamkni }, 'Zamknout') || '');
  listy.replaceChildren(...Object.entries({ hra: 'Hra', sady: 'Sady otázek', odkazy: 'QR kódy a projekce', nastaveni: 'Nastavení' }).map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(zalozka === k), onclick: () => { zalozka = k; upravuji = null; kresli(); } }, t)));
}
function kresli() { kresliHlavu(); obsah.replaceChildren(); ({ hra: kresliHru, sady: kresliSady, odkazy: kresliOdkazy, nastaveni: kresliNastaveni })[zalozka](); }

async function spustSadu(s, ponechat) {
  let cista; try { cista = zkontroluj(s); } catch (e) { return hlaska(e.message, true); }
  const tymy = ponechat && G ? Object.fromEntries(Object.entries(G.tymy).map(([i, t]) => [i, { ...t, uprava: 0, zolik: null }])) : {};
  if (!(await uloz('hra.sada', cista))) return;
  G = J.novaHra(cista, nast, tymy); if (DEMO) srovnej(); odeslanyObr = null; zalozka = 'hra'; kresli(); zmena();
}

let podpisHry = '';
function kresliHru() {
  if (zalozka !== 'hra' || !H) return;
  if (!G) return obsah.replaceChildren(h('div', { class: 'sloupec' }, h('h2', {}, 'Vyber sadu a začni'), h('p', {}, 'Otevři Sady otázek a u té správné klepni na Hrát.'), h('div', {}, h('button', { class: 'hl', onclick: () => { zalozka = 'sady'; kresli(); } }, 'Sady otázek'))));
  if (!$('.dva', obsah)) {
    podpisHry = '';
    obsah.replaceChildren(h('div', { class: 'dva' }, h('div', { class: 'panel' }), h('div', { class: 'sloupec' }, h('h3', {}, 'Přihlášení týmů'), h('div', { style: 'max-width:14rem' }, qr(adresa('index.html', H.kod))), h('p', { id: 'online', class: 'tlum' }),
      h('div', { class: 'rada' }, h('a', { class: 'tl', target: '_blank', href: adresa('platno.html', H.kod) }, 'Otevřít projekci'), h('button', { onclick: vysledky }, 'Stáhnout výsledky')),
      h('div', { class: 'rada' }, jistota('Hrát znovu se stejnými týmy', 'Smazat body?', () => spustSadu(G.sada, true), { class: 'tichy' }), jistota('Nová hra od nuly', 'Smazat i týmy?', () => spustSadu(G.sada), { class: 'tichy' })),
      h('p', { class: 'tlum' }, 'Tenhle panel nech během kvízu otevřený, hra běží v něm. Když ho omylem zavřeš nebo obnovíš, otevři ho znovu ve stejném prohlížeči a pokračuje se, kde se skončilo.'))));
  }
  const M = J.moderatorsky(G, Date.now()); if (M.S.zbyva !== undefined) M.S.konec = G.konec;
  const { zbyva, ...bez } = M.S, p = JSON.stringify([M, bez], (k, v) => (k === 'zbyva' ? undefined : v));
  if (p !== podpisHry) { podpisHry = p; panel($('.panel', obsah), M, povel); }
  kresliOnline();
}
function kresliOnline() {
  const e = $('#online'); if (!e || !G) return; const ted = Date.now();
  const mrtve = Object.values(G.tymy).filter((t) => !t.klienti.some((c) => ted - (naposled[c] || 0) < 45000)).map((t) => t.jmeno);
  e.textContent = `${tymu(Object.keys(G.tymy).length)} ve hře.` + (mrtve.length ? ` Telefon spí nebo je mimo signál: ${mrtve.join(', ')}.` : '') + ` Moderátor na telefonu: ${Object.values(moderatori).some((t) => ted - t < 20000) ? 'připojen' : 'nepřipojen'}.`;
}
function stahni(jmeno, data, typ = 'application/json') { const a = h('a', { href: URL.createObjectURL(new Blob([data], { type: typ })), download: jmeno }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const soubor = (s) => (J.norm(s).replace(/ /g, '-') || 'kviz');
function vysledky() {
  // Apostrof brání tomu, aby Excel vzal název týmu jako vzorec.
  const b = (x) => `"${String(x).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  stahni(`vysledky-${soubor(G.sada.nazev)}.csv`, '\ufeffPořadí;Tým;Body\r\n' + J.poradi(G).map((t) => `${t.misto};${b(t.jm)};${t.b}`).join('\r\n'), 'text/csv');
}

// ---------- sady ----------
function kresliSady() {
  if (upravuji) return kresliEditor();
  const vloz = h('textarea', { placeholder: 'Vlož JSON (i ze staré verze kvízu) nebo řádky z Excelu: okruh, otázka, správná odpověď, špatná, špatná, špatná', 'aria-label': 'Text k importu' });
  const nacti = async (t) => { try { const s = importuj(t); sady.push(s); if (await uloz('sady', sady)) { hlaska(`Načteno: ${s.nazev}`); kresliSady(); } else sady.pop(); } catch (e) { hlaska(e.message, true); } };
  const f = h('input', { type: 'file', accept: '.json,.txt,.csv,.tsv', hidden: true, onchange: async (e) => { if (e.target.files[0]) nacti(await e.target.files[0].text()); } });
  obsah.replaceChildren(h('div', { class: 'dva' },
    h('div', { class: 'sloupec' }, h('div', { class: 'rada' }, h('h2', {}, 'Sady otázek'), h('button', { class: 'pravo', onclick: () => { upravuji = prazdnaSada(); sady.push(upravuji); uloz('sady', sady); kresliSady(); } }, 'Nová sada')),
      h('ul', { class: 'seznam' }, sady.map((s) => h('li', {}, h('span', { class: 'jm' }, h('b', {}, s.nazev), h('br', {}), h('small', { class: 'tlum' }, `${sklon(s.okruhy.length, 'okruh', 'okruhy', 'okruhů')}, ${sklon(pocetOtazek(s), 'otázka', 'otázky', 'otázek')}${s.rozstrel ? ', rozstřel' : ''}`)),
        G && G.faze !== 'finale' && Object.keys(G.tymy).length ? jistota('Hrát', 'Ukončit rozehranou hru?', () => spustSadu(s, true), { class: 'hl' }) : h('button', { class: 'hl', onclick: () => spustSadu(s, true) }, 'Hrát'), h('button', { onclick: () => { upravuji = s; kresliSady(); } }, 'Upravit'), h('button', { onclick: () => stahni(`${soubor(s.nazev)}.json`, JSON.stringify(s, null, 2)) }, 'Stáhnout'),
        jistota('Smazat', 'Opravdu smazat?', () => { sady = sady.filter((x) => x !== s); uloz('sady', sady); kresliSady(); }, { class: 'tichy' }))))),
    h('div', { class: 'sloupec' }, h('h3', {}, 'Načíst otázky'), vloz, h('div', { class: 'rada' }, h('button', { class: 'hl', onclick: () => vloz.value.trim() && nacti(vloz.value) }, 'Načíst text'), h('button', { onclick: () => f.click() }, 'Ze souboru'), f),
      h('h3', {}, 'Nechat otázky připravit'), h('p', { class: 'tlum' }, 'Zkopíruj zadání do Claude, doplň téma a výsledek vlož sem nahoru. Fakta před kvízem zkontroluj.'), h('div', {}, h('button', { onclick: () => kopiruj(ZADANI_AI) }, 'Kopírovat zadání')))));
}

async function zmensi(file) {
  const b = await createImageBitmap(file); let m = Math.min(1, 1100 / Math.max(b.width, b.height)), kv = .8, d;
  do { const c = h('canvas', { width: Math.round(b.width * m), height: Math.round(b.height * m) }); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); d = c.toDataURL('image/jpeg', kv); if (kv > .5) kv -= .1; else m *= .8; } while (d.length > 150000);
  return d;
}

function kresliEditor(otevri) {
  const s = upravuji; let c;
  const ul = () => { clearTimeout(c); c = setTimeout(() => uloz('sady', sady), 400); };
  const znovu = (o) => { uloz('sady', sady); const y = scrollY; kresliEditor(o); scrollTo(0, y); };
  const vstup = (obj, k, a = {}) => h('input', { value: obj[k] ?? '', ...a, oninput: (e) => { const v = e.target.value; if (v === '' && a.vol) delete obj[k]; else obj[k] = a.type === 'number' ? Number(v) : v; ul(); } });
  const popisek = (t, e) => h('label', {}, t, e);
  const posun = (pole, i, o) => { const [x] = pole.splice(i, 1); pole.splice(i + o, 0, x); };
  const telo = (o, okr, i) => {
    const typ = h('select', { onchange: (e) => { const n = { ...prazdnaOtazka(e.target.value), text: o.text }; for (const k of ['body', 'limit', 'kdy', 'titulek', 'fakt', 'vypravej', 'udalost', 'poznamka', 'vysvetleni', 'obrazek']) if (o[k]) n[k] = o[k]; okr.otazky[i] = n; znovu(n); } }, [['abcd', 'Výběr z možností'], ['text', 'Psaná odpověď'], ['odhad', 'Tip na číslo'], ['volba', 'Rozhodnutí v příběhu']].map(([v, t]) => h('option', { value: v, selected: o.typ === v }, t)));
    const foto = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => { try { o.obrazek = await zmensi(e.target.files[0]); znovu(o); } catch { hlaska('Obrázek se nepodařilo načíst', true); } } });
    return h('div', { class: 'telo' },
      popisek('Otázka', h('textarea', { value: o.text, maxlength: 400, oninput: (e) => { o.text = e.target.value; ul(); } })),
      o.typ === 'abcd' && h('div', { class: 'sloupec', style: 'gap:.5rem' }, h('b', {}, 'Možnosti, u správné zaškrtni kolečko'), o.moznosti.map((m, j) => h('div', { class: 'rada', style: 'flex-wrap:nowrap' }, h('input', { type: 'radio', name: 'r' + s.okruhy.indexOf(okr) + '.' + i, checked: o.spravne === j, 'aria-label': `Správná je ${'ABCDEF'[j]}`, onchange: () => { o.spravne = j; ul(); } }), h('input', { value: m, 'aria-label': `Možnost ${'ABCDEF'[j]}`, maxlength: 160, oninput: (e) => { o.moznosti[j] = e.target.value; ul(); } })))),
      o.typ === 'volba' && h('div', { class: 'sloupec' }, popisek('Nadpis', vstup(o, 'titulek', { vol: true, maxlength: 60 })), popisek('Vyprávění, čte jen moderátor', h('textarea', { value: o.vypravej || '', maxlength: 900, rows: 6, oninput: (e) => { o.vypravej = e.target.value; ul(); } })), popisek('Dobový fakt na plátno', vstup(o, 'fakt', { vol: true, maxlength: 200 })),
        (() => { const u = (o.udalost ||= {}); return h('div', { class: 'sloupec' }, h('b', {}, 'Historická událost po výsledku (nepovinné)'), h('div', { class: 'male' }, popisek('Název', vstup(u, 'nazev', { vol: true, maxlength: 50 })), popisek('Velké číslo', vstup(u, 'cislo', { vol: true, maxlength: 40 }))), popisek('Co se dělo', h('textarea', { value: u.text || '', maxlength: 420, rows: 4, oninput: (e) => { u.text = e.target.value; ul(); } })), popisek('Co si z toho vzít', vstup(u, 'lekce', { vol: true, maxlength: 220 }))); })(),
        o.moznosti.map((m, j) => { const n = (o.nasledky[j] ||= { text: '', ucinek: {} }), P = 'ABCDEF'[j]; return h('div', { class: 'sloupec', style: 'gap:.5rem' }, popisek(`Možnost ${P}`, h('input', { value: m, maxlength: 160, oninput: (e) => { o.moznosti[j] = e.target.value; ul(); } })), popisek(`Jak dopadne ${P}`, h('textarea', { value: n.text, maxlength: 260, rows: 2, oninput: (e) => { n.text = e.target.value; ul(); } })), h('div', { class: 'male' }, popisek('Peníze + / −', vstup(n.ucinek, 'uspory', { vol: true })), popisek('Radost + / −', vstup(n.ucinek, 'radost', { vol: true })))); })),
      o.typ === 'text' && popisek('Správná odpověď, další uznávané odděl lomítkem', h('input', { value: o.spravne.join(' / '), oninput: (e) => { o.spravne = e.target.value.split('/').map((x) => x.trim()); ul(); } })),
      o.typ === 'odhad' && h('div', { class: 'male' }, popisek('Správné číslo', vstup(o, 'spravne', { inputmode: 'decimal' })), popisek('Jednotka', vstup(o, 'jednotka', { vol: true, placeholder: 'm, kg, Kč…' }))),
      h('div', { class: 'male' }, popisek('Typ', typ), popisek('Body', vstup(o, 'body', { type: 'number', min: 1, max: 20, placeholder: '1', vol: true })), popisek('Čas v sekundách', vstup(o, 'limit', { type: 'number', min: 5, max: 600, placeholder: String(nast.limit), vol: true }))),
      popisek('Rok a věk u příběhu (nepovinné)', vstup(o, 'kdy', { vol: true, maxlength: 40, placeholder: '1992, 47 let' })),
      h('div', { class: 'male' }, popisek('Zajímavost k odpovědi (uvidí všichni)', vstup(o, 'vysvetleni', { vol: true })), popisek('Poznámka jen pro moderátora', vstup(o, 'poznamka', { vol: true }))),
      o.obrazek && h('img', { class: 'fotka', style: 'max-height:9rem;margin:0', src: o.obrazek, alt: 'Obrázek k otázce' }),
      h('div', { class: 'rada' }, h('button', { onclick: () => foto.click() }, o.obrazek ? 'Vyměnit obrázek' : 'Přidat obrázek'), foto, o.obrazek && h('button', { class: 'tichy', onclick: () => { delete o.obrazek; znovu(o); } }, 'Odebrat obrázek'),
        h('button', { class: 'tichy', disabled: i === 0, onclick: () => { posun(okr.otazky, i, -1); znovu(o); } }, 'Nahoru'), h('button', { class: 'tichy', disabled: i === okr.otazky.length - 1, onclick: () => { posun(okr.otazky, i, 1); znovu(o); } }, 'Dolů'), jistota('Smazat otázku', 'Opravdu?', () => { okr.otazky.splice(i, 1); znovu(); }, { class: 'tichy' })));
  };
  obsah.replaceChildren(h('div', { class: 'editor' },
    h('div', { class: 'rada' }, h('button', { onclick: () => { clearTimeout(c); uloz('sady', sady); try { zkontroluj(s); } catch (e) { hlaska('Uloženo, ale ještě chybí: ' + e.message, true); } upravuji = null; kresliSady(); } }, 'Hotovo'), h('span', { class: 'tlum' }, 'Ukládá se průběžně do tohoto prohlížeče.')),
    popisek('Název sady', vstup(s, 'nazev', { maxlength: 80 })),
    s.okruhy.map((okr, oi) => h('div', { class: 'okr' }, h('div', { class: 'rada' }, vstup(okr, 'nazev', { 'aria-label': 'Název okruhu', maxlength: 60 }), h('button', { class: 'tichy', disabled: oi === 0, onclick: () => { posun(s.okruhy, oi, -1); znovu(); } }, 'Nahoru'), jistota('Smazat okruh', 'I s otázkami?', () => { s.okruhy.splice(oi, 1); znovu(); }, { class: 'tichy' })),
      popisek('Příběh na úvod okruhu (nepovinné)', vstup(okr, 'pribeh', { vol: true, maxlength: 450 })),
      okr.otazky.map((o, i) => { const d = h('details', { open: otevri === o, ontoggle: () => { if (d.open && !$('.telo', d)) d.append(telo(o, okr, i)); } }, h('summary', {}, `${i + 1}. ${o.text || 'Nová otázka'}`)); if (otevri === o) d.append(telo(o, okr, i)); return d; }),
      h('div', {}, h('button', { onclick: () => { const n = prazdnaOtazka(); okr.otazky.push(n); znovu(n); } }, 'Přidat otázku')))),
    h('div', {}, h('button', { onclick: () => { s.okruhy.push({ nazev: `${s.okruhy.length + 1}. okruh`, otazky: [prazdnaOtazka()] }); znovu(); } }, 'Přidat okruh')),
    h('div', { class: 'okr' }, h('h3', {}, 'Rozstřel při remíze'), h('p', { class: 'tlum' }, 'Otázka na číslo. Použije se jen tehdy, když na konci vede víc týmů se stejným počtem bodů.'), (() => { const r = (s.rozstrel ||= { typ: 'odhad', text: '', spravne: '' }); return h('div', { class: 'male' }, popisek('Otázka', vstup(r, 'text')), popisek('Správné číslo', vstup(r, 'spravne', { inputmode: 'decimal' })), popisek('Jednotka', vstup(r, 'jednotka', { vol: true }))); })())));
}

// ---------- odkazy, QR, projekce ----------
const POHLEDY = { auto: 'Průběh hry', qr: 'QR kód pro přihlášení', zebricek: 'Stále pořadí', cas: 'Jen odpočet' };
let ukazModeratora = false;
function kresliOdkazy() {
  if (zalozka !== 'odkazy' || !H || obsah.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
  const od = (nazev, popis, url, dalsi, tajny) => tajny && !ukazModeratora ? h('div', { class: 'odkaz' }, h('h3', {}, nazev), h('p', { class: 'tlum' }, popis), h('div', {}, h('button', { onclick: () => { ukazModeratora = true; kresliOdkazy(); setTimeout(() => { ukazModeratora = false; kresliOdkazy(); }, 60000); } }, 'Ukázat na minutu'))) : h('div', { class: 'odkaz' }, h('h3', {}, nazev), h('p', { class: 'tlum' }, popis), qr(url), h('div', { class: 'rada' }, h('button', { onclick: () => kopiruj(url) }, 'Kopírovat odkaz'), h('a', { class: 'tl', href: url, target: '_blank' }, 'Otevřít')), dalsi);
  const ziva = Object.entries(platna).filter(([, p]) => Date.now() - p.kdy < 20000).sort((a, b) => a[1].cislo - b[1].cislo);
  obsah.replaceChildren(h('div', { class: 'sloupec', style: 'gap:2rem' },
    h('div', { class: 'odkazy' },
      od('Hráči', 'Na stoly a na plátno. Kód zůstává stejný, kartičky můžeš používat opakovaně.', adresa('index.html', H.kod), h('div', {}, h('button', { class: 'hl', onclick: tiskni }, 'Vytisknout kartičky na stoly'))),
      od('Moderátor', 'Ovládání z telefonu i se správnými odpověďmi. Kdo má tenhle kód, řídí hru, proto je skrytý.', adresa('moderator.html', `${H.kod}.${klice.token}`), h('div', {}, jistota('Zneplatnit starý odkaz', 'Vytvořit nový?', () => { klice.token = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join(''); uloz('klice', klice); moderatori = {}; kresliOdkazy(); }, { class: 'tichy' })), true),
      od('Projekce', 'Otevři na každém plátně nebo televizi zvlášť, kolikrát chceš.', adresa('platno.html', H.kod))),
    h('div', { class: 'sloupec' }, h('h2', {}, 'Připojené projekce'), ziva.length ? h('ul', { class: 'seznam' }, ziva.map(([c, p]) => h('li', {}, h('span', { class: 'jm' }, h('b', {}, `Plátno ${p.cislo}`)), h('select', { 'aria-label': `Co ukazuje plátno ${p.cislo}`, onchange: (e) => { p.pohled = e.target.value; e.target.blur(); H.jednomu(c, { t: 'platno', ...p }); } }, Object.entries(POHLEDY).map(([k, t]) => h('option', { value: k, selected: p.pohled === k }, t)))))) : h('p', { class: 'tlum' }, 'Zatím žádná. Jakmile projekci otevřeš, objeví se tady a vybereš, co má ukazovat.'))));
}
function tiskni() {
  $('.tisk').replaceChildren(...Array.from({ length: 6 }, () => h('div', {}, h('h2', {}, 'Hospodský kvíz'), qr(adresa('index.html', H.kod)), h('b', {}, peknyKod(H.kod)), h('span', {}, 'Naskenujte, pojmenujte tým a hrajte.'), h('small', {}, 'Stačí jeden telefon na stůl.'))));
  print();
}

// ---------- nastavení ----------
function kresliNastaveni() {
  const zm = (k, v) => { nast[k] = v; uloz('nastaveni', nast); if (G) { G.nast = { ...nast }; zmena(); } };
  const zat = (k, t, p) => h('div', {}, h('label', { class: 'volba' }, h('input', { type: 'checkbox', checked: nast[k], onchange: (e) => zm(k, e.target.checked) }), t), h('p', { class: 'tlum' }, p));
  const st = h('input', { type: 'password', placeholder: 'Současné heslo', 'aria-label': 'Současné heslo', autocomplete: 'current-password' }), no = h('input', { type: 'password', placeholder: 'Nové heslo, aspoň 8 znaků', 'aria-label': 'Nové heslo', autocomplete: 'new-password' });
  obsah.replaceChildren(h('div', { class: 'dva' }, h('div', { class: 'sloupec' }, h('h2', {}, 'Pravidla'),
    h('label', {}, 'Čas na otázku v sekundách', h('input', { type: 'number', min: 5, max: 600, value: nast.limit, style: 'max-width:9rem', onchange: (e) => zm('limit', Math.min(600, Math.max(5, Math.round(+e.target.value) || 30))) })),
    h('label', {}, 'Správné odpovědi ukázat', h('select', { style: 'max-width:20rem', disabled: G && !['lobby', 'okruh', 'tabulka', 'finale'].includes(G.faze), onchange: (e) => zm('odhal', e.target.value) }, h('option', { value: 'hned', selected: nast.odhal === 'hned' }, 'hned po každé otázce'), h('option', { value: 'okruh', selected: nast.odhal === 'okruh' }, 'najednou po celém okruhu'))),
    zat('zolik', 'Žolík', 'Každý tým může jednou za hru vsadit na okruh a mít z něj dvojnásobek bodů.'),
    zat('rychlost', 'Bod navíc za rychlost', 'Dostane ho nejrychlejší správná odpověď. U pomalejšího signálu to nemusí být fér.')),
    !DEMO && h('div', { class: 'sloupec' }, h('h2', {}, 'Heslo a záloha'), h('p', {}, 'Sady, pravidla i kód kvízu jsou jen v tomto prohlížeči, zašifrované heslem. Zálohou je přeneseš na jiný počítač, otevře ji stejné heslo.'), h('div', { class: 'rada' }, h('button', { onclick: async () => stahni('zaloha-kvizu.json', await trezor.zaloha()) }, 'Stáhnout zálohu'), obnova()),
      h('form', { class: 'sloupec', onsubmit: async (e) => { e.preventDefault(); if (no.value.length < 8) return hlaska('Nové heslo musí mít aspoň 8 znaků', true); if (!(await trezor.zmenHeslo(st.value, no.value))) hlaska('Současné heslo nesedí', true); } }, h('h3', {}, 'Změna hesla'), st, no, h('div', {}, h('button', {}, 'Změnit heslo')))) || ''));
}

// ---------- cvičné týmy v demu ----------
const CVICNI = ['Pivní skauti', 'Tři v sudu', 'Poslední runda', 'Bez pěny'];
let botKlic = '';
const srovnej = () => { for (const [i, jm] of CVICNI.entries()) if (!J.tymKlienta(G, 'bot' + i)) J.prihlas(G, 'bot' + i, jm); };
function cvicni() {
  if (!G) return;
  const bot = (i) => J.tymKlienta(G, 'bot' + i), poz = J.pozice(G); for (const i in CVICNI) naposled['bot' + i] = Date.now();
  if (poz === botKlic) return; botKlic = poz;
  if (G.faze === 'okruh') { const t = bot(G.o); if (t) setTimeout(() => { if (J.vsadZolika(G, t)) zmena(); }, 1500); }
  if (G.faze !== 'otazka') return;
  const ot = J.otazka(G), k = J.klic(G);
  CVICNI.forEach((_, i) => setTimeout(() => {
    const dobre = Math.random() < .75 - i * .12;
    const v = ot.typ === 'volba' ? Math.floor(Math.random() * ot.moznosti.length) : ot.typ === 'abcd' ? (dobre ? ot.spravne : Math.floor(Math.random() * ot.moznosti.length)) : ot.typ === 'text' ? (dobre ? ot.spravne[0] : 'to nevíme') : Math.round(ot.spravne * (1 + (Math.random() - .5) * .08 * (i + 1)));
    if (J.odpovez(G, bot(i), k, v, Date.now())) zmena(false);
  }, 1500 + Math.random() * 7000));
}

// ---------- start ----------
async function start() {
  if (!DEMO && !povoleny(await kodSpravce(klice))) return obsah.replaceChildren(h('div', { class: 'zamek' }, h('h1', {}, 'Tenhle kód tu není povolený'), h('p', {}, `Tvůj kód je ${peknyKod(await kodSpravce(klice))}. Majitel webu ho musí přidat do config.js.`), h('div', { class: 'rada' }, obnova())));
  H = await hostitel(klice, { prijem, zmena: (jo) => { kresliHlavu(); if (jo) zmena(); } });
  if (DEMO) { const ch = sady.find((s) => s.id === new URLSearchParams(location.search).get('sada')); if (!G || G.faze === 'finale' || (ch && G.sada.id !== ch.id)) await spustSadu(ch || sady[0]); if (G) srovnej(); botKlic = G.faze === 'otazka' ? '' : botKlic; }
  bdeni(); kresli(); vysli();
  // Časovač běží ve workeru, protože karty na pozadí prohlížeč zpomaluje.
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),250)'])));
  let i = 0; w.onmessage = () => { if (DEMO) cvicni(); if (G && J.tik(G, Date.now())) zmena(); if (++i % 16 === 0) { H.vsem({ t: 'tep', stav: posledniStav }); kresliOnline(); } };
}
kresliHlavu();
obsah.replaceChildren(h('div', { class: 'sloupec' }, h('h2', {}, 'Kvíz už je otevřený v jiném okně'), h('p', {}, 'Hru může řídit jen jeden panel. Zavři ten druhý a tenhle se sám rozběhne.')));
navigator.locks ? navigator.locks.request(DEMO ? 'kviz-demo' : 'kviz-hostitel', () => { start(); return new Promise(() => {}); }) : start();
