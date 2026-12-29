// Sady otázek: kontrola, import (vlastní formát, původní formát v01, tabulka), export.
import { cislo } from './jadro.js?v=2.5';

export const id = () => Math.random().toString(36).slice(2, 10);
export const prazdnaOtazka = (typ = 'abcd') => ({
  typ, text: '', ...(typ === 'abcd' ? { moznosti: ['', '', '', ''], spravne: 0 } : typ === 'text' ? { spravne: [''] } : typ === 'volba' ? { moznosti: ['', '', ''], nasledky: [1, 2, 3].map(() => ({ text: '', ucinek: {} })) } : { spravne: '', jednotka: '' }),
});
export const prazdnaSada = () => ({ id: id(), nazev: 'Nová sada', okruhy: [{ nazev: '1. okruh', otazky: [prazdnaOtazka()] }] });

const t = (v, n = 400) => String(v ?? '').trim().slice(0, n);
const bezpecnyObrazek = (u) => (/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u || '') ? u : undefined);

const UCTY = ['uspory', 'akcie', 'byt'];
const cisla = (x, klice) => Object.fromEntries(klice.map((k) => [k, cislo(x?.[k] ?? '')]).filter(([, v]) => v !== null));
/** Co rozhodnutí udělá: změna účtů a radosti, krat = násobek účtu, presun = [odkud, kam, podíl], pul = srovnat úspory a akcie napůl. */
function ucinekZ(x) {
  const u = cisla(x, [...UCTY, 'radost']), krat = cisla(x?.krat, UCTY), p = x?.presun;
  if (Object.keys(krat).length) u.krat = krat;
  if (Array.isArray(p) && UCTY.includes(p[0]) && UCTY.includes(p[1]) && p[2] > 0 && p[2] <= 1) u.presun = [p[0], p[1], p[2]];
  if (x?.pul) u.pul = 1;
  return u;
}

function otazkaZ(x, kde) {
  if (!x || typeof x !== 'object') throw Error(`${kde}: chybí otázka`);
  const text = t(x.text);
  if (!text) throw Error(`${kde}: chybí text otázky`);
  const o = { typ: x.typ || 'abcd', text };
  if (o.typ === 'abcd') {
    const syrove = x.moznosti || x.options;
    if (!Array.isArray(syrove)) throw Error(`${kde}: chybí možnosti`);
    // Prázdné možnosti vypadnou, index správné se musí přepočítat s nimi.
    let sp = x.spravne;
    if (x.correctAnswer !== undefined) sp = syrove.findIndex((m) => t(m).toLowerCase() === t(x.correctAnswer).toLowerCase());
    if (!Number.isInteger(sp) || !t(syrove[sp])) throw Error(`${kde}: není označená správná možnost`);
    o.moznosti = syrove.map((m) => t(m, 160)).filter(Boolean);
    o.spravne = syrove.slice(0, sp).filter((m) => t(m)).length;
    if (o.moznosti.length < 2 || o.moznosti.length > 6) throw Error(`${kde}: potřebuje 2 až 6 možností`);
  } else if (o.typ === 'volba') {
    if (!Array.isArray(x.moznosti) || !Array.isArray(x.nasledky)) throw Error(`${kde}: chybí možnosti nebo následky`);
    const dvojice = x.moznosti.map((m, i) => [t(m, 160), x.nasledky[i]]).filter(([m]) => m);
    if (dvojice.length < 2 || dvojice.length > 6) throw Error(`${kde}: potřebuje 2 až 6 možností`);
    if (dvojice.some(([, n]) => !t(n?.text))) throw Error(`${kde}: u každé možnosti musí být následek`);
    o.moznosti = dvojice.map(([m]) => m);
    o.nasledky = dvojice.map(([, n]) => ({ text: t(n.text, 260), ucinek: ucinekZ(n.ucinek) }));
    if (Number.isInteger(x.bez) && x.bez >= 0 && x.bez < dvojice.length) o.bez = x.bez;
    if (x.mezitim) o.mezitim = { pricti: cislo(x.mezitim.pricti) ?? 0, dluh: cislo(x.mezitim.dluh) ?? 1, rust: cisla(x.mezitim.rust, UCTY) };
    o.bod = Math.max(1, cislo(x.bod) ?? 100000); o.mena = t(x.mena, 5) || 'Kč';
  } else if (o.typ === 'text') {
    o.spravne = [].concat(x.spravne).map((s) => t(s, 80)).filter(Boolean);
    if (!o.spravne.length) throw Error(`${kde}: chybí správná odpověď`);
  } else if (o.typ === 'odhad') {
    o.spravne = cislo(x.spravne);
    if (o.spravne === null) throw Error(`${kde}: správná odpověď musí být číslo`);
    if (t(x.jednotka)) o.jednotka = t(x.jednotka, 20);
  } else throw Error(`${kde}: neznámý typ „${t(o.typ, 20)}“`);
  const cele = (v, min, max) => { const n = Math.round(Number(v)); return n >= min && n <= max ? n : undefined; };
  const b = cele(x.body, 1, 20), l = cele(x.limit ?? x.timeLimit, 5, 600);
  if (b && b !== 1) o.body = b;
  if (l) o.limit = l;
  for (const [k, n] of [['titulek', 60], ['fakt', 200], ['vypravej', 900]]) if (t(x[k])) o[k] = t(x[k], n);
  if (t(x.udalost?.nazev)) { o.udalost = {}; for (const [k, n] of [['nazev', 50], ['cislo', 40], ['text', 420], ['lekce', 220], ['zdroj', 200]]) if (t(x.udalost[k])) o.udalost[k] = t(x.udalost[k], n); }
  if (t(x.kdy)) o.kdy = t(x.kdy, 40);
  if (t(x.poznamka)) o.poznamka = t(x.poznamka);
  if (t(x.vysvetleni)) o.vysvetleni = t(x.vysvetleni);
  if (bezpecnyObrazek(x.obrazek)) o.obrazek = x.obrazek;
  return o;
}

/** Zkontroluje a srovná sadu. Při chybě vyhodí srozumitelnou hlášku s místem. */
export function zkontroluj(d) {
  const okruhy = d?.okruhy || d?.categories;
  if (!Array.isArray(okruhy) || !okruhy.length) throw Error('Sada nemá žádné okruhy');
  const s = {
    id: t(d.id, 40) || id(), nazev: t(d.nazev || d.quizName, 80) || 'Bez názvu',
    okruhy: okruhy.map((o, i) => {
      const nazev = t(o.nazev || o.name, 60) || `${i + 1}. okruh`, ot = o.otazky || o.questions;
      if (!Array.isArray(ot) || !ot.length) throw Error(`Okruh „${nazev}“ nemá žádnou otázku`);
      return { nazev, ...(t(o.pribeh) && { pribeh: t(o.pribeh, 450) }), otazky: ot.map((x, j) => otazkaZ(x, `${nazev}, otázka ${j + 1}`)) };
    }),
  };
  if (d.rozstrel && t(d.rozstrel.text)) s.rozstrel = otazkaZ({ ...d.rozstrel, typ: 'odhad' }, 'Rozstřel');
  // Závěr příběhu podle toho, kolik procent bodů tým získal.
  const konce = [].concat(d.konce || []).filter((k) => k && t(k.text)).map((k) => ({ ...(k.od !== undefined || (k.radost === undefined && k.penize === undefined) ? { od: cislo(k.od) ?? 0 } : cisla(k, ['radost', 'penize'])), text: t(k.text, 200) })).sort((a, b) => (b.od ?? 0) - (a.od ?? 0));
  if (konce.length) s.konce = konce;
  return s;
}

/** Tabulka vložená z Excelu/Sheets: okruh | otázka | správně | špatně | špatně | špatně */
function zTabulky(text) {
  const odd = text.includes("\t") ? "\t" : ";";
  const radky = text.split(/\r?\n/).map((r) => r.split(odd).map((b) => b.trim())).filter((r) => r.some(Boolean));
  if (radky[0] && /^okruh$/i.test(radky[0][0])) radky.shift();
  const okruhy = [];
  radky.forEach((r, i) => {
    const [nazev, otazka, spravne, ...jine] = r;
    if (!otazka || !spravne) throw Error(`Řádek ${i + 1}: čekám okruh, otázku a správnou odpověď`);
    let o = okruhy.find((x) => x.nazev === (nazev || okruhy.at(-1)?.nazev));
    if (!o) okruhy.push((o = { nazev: nazev || '1. okruh', otazky: [] }));
    const spatne = jine.filter(Boolean).slice(0, 5);
    if (spatne.length) {
      const kam = Math.floor(Math.random() * (spatne.length + 1));
      o.otazky.push({ typ: 'abcd', text: otazka, moznosti: [...spatne.slice(0, kam), spravne, ...spatne.slice(kam)], spravne: kam });
    } else if (cislo(spravne) !== null) o.otazky.push({ typ: 'odhad', text: otazka, spravne });
    else o.otazky.push({ typ: 'text', text: otazka, spravne: spravne.split('/') });
  });
  return { nazev: 'Sada z tabulky', okruhy };
}

export function importuj(text) {
  text = text.replace(/^\uFEFF/, '').trim();
  const json = text.match(/^```(?:json)?\s*([\s\S]*?)```$/)?.[1] || text;
  let d;
  if (/^[[{]/.test(json)) { try { d = JSON.parse(json); } catch (e) { throw Error('Soubor není platný JSON: ' + e.message); } }
  else d = zTabulky(text);
  const s = zkontroluj(d);
  s.id = id();
  return s;
}

export const pocetOtazek = (s) => s.okruhy.reduce((a, o) => a + o.otazky.length, 0);

export const ZADANI_AI = `Připrav sadu otázek pro hospodský kvíz na téma: [DOPLŇ TÉMA].
4 okruhy po 6 otázkách, od lehkých po těžší, vtipně, ale fakticky přesně. Každý fakt ověř.
Vrať jen JSON přesně v tomto tvaru:
{"nazev":"…","okruhy":[{"nazev":"…","otazky":[
 {"typ":"abcd","text":"…","moznosti":["…","…","…","…"],"spravne":0,"vysvetleni":"krátká zajímavost"},
 {"typ":"odhad","text":"…","spravne":1842,"jednotka":""},
 {"typ":"text","text":"…","spravne":["odpověď","uznávaná varianta"],"poznamka":"jen pro moderátora"}
]}],"rozstrel":{"text":"otázka na číslo","spravne":330,"jednotka":"m"}}
"spravne" je u abcd pořadí správné možnosti od nuly a střídej ho.`;
