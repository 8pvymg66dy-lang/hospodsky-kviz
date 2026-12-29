// Herní jádro. Čisté funkce bez prohlížeče, aby šly testovat v Node (testy/jadro.test.mjs).
// Body se nikdy nepřičítají průběžně: vždy se dopočítají z uložených odpovědí,
// takže každá dodatečná oprava (uznaná odpověď, vyhozený tým) se hned promítne všude.

export const VYCHOZI_NASTAVENI = { limit: 30, odhal: 'hned', zolik: true, rychlost: false };
export const MAX_TYMU = 60;
const REZERVA_MS = 900; // tolerance na zpoždění mobilního signálu

export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function cislo(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v ?? '').replace(/[\s\u00a0]/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

const nahodne = () => Math.random().toString(36).slice(2, 8);

export function novaHra(sada, nast = {}, tymy = {}) {
  return {
    hra: nahodne(), sada, nast: { ...VYCHOZI_NASTAVENI, ...nast },
    faze: 'lobby', o: 0, q: 0, rozstrel: null, start: null, konec: null, pauza: null,
    tymy, odpovedi: {}, uznane: {}, hotove: {}, historie: [],
  };
}

// ---------- kde právě jsme ----------
export const okruh = (G) => G.sada?.okruhy[G.o];
export const otazka = (G) => (G.rozstrel ? G.sada.rozstrel : okruh(G)?.otazky[G.q]);
export const klic = (G, o = G.o, q = G.q) => (G.rozstrel && o === G.o && q === G.q ? 'R' : `${o}.${q}`);
export const pozice = (G) => [G.hra, G.faze, G.rozstrel ? 'R' : '', G.o, G.q, G.pauza ? 'p' : ''].join('/');
const otazkaKlice = (G, k) => (k === 'R' ? G.sada.rozstrel : G.sada.okruhy[+k.split('.')[0]].otazky[+k.split('.')[1]]);
const limitOt = (G) => (otazka(G).limit || G.nast.limit) * 1000;

// ---------- bodování ----------
function spravneTexty(G, k) {
  const ot = otazkaKlice(G, k);
  const s = new Set([].concat(ot.spravne).map(norm));
  for (const [n, ano] of Object.entries(G.uznane[k] || {})) ano ? s.add(n) : s.delete(n);
  return s;
}

/** Kdo má otázku správně (ID týmů, seřazené podle rychlosti). */
export function uspesni(G, k) {
  const ot = otazkaKlice(G, k);
  const odp = Object.entries(G.odpovedi[k] || {}).filter(([t]) => G.tymy[t]);
  let ok = [];
  if (ot.typ === 'abcd') ok = odp.filter(([, a]) => a.v === ot.spravne);
  else if (ot.typ === 'text') { const s = spravneTexty(G, k); ok = odp.filter(([, a]) => s.has(norm(a.v))); }
  else {
    const min = Math.min(...odp.map(([, a]) => Math.abs(a.v - ot.spravne)));
    ok = odp.filter(([, a]) => Math.abs(a.v - ot.spravne) === min);
  }
  return ok.sort((a, b) => a[1].t - b[1].t).map(([t]) => t);
}

export function body(G) {
  const b = Object.fromEntries(Object.entries(G.tymy).map(([t, x]) => [t, x.uprava || 0]));
  for (const k of Object.keys(G.hotove)) {
    if (k === 'R') continue;
    const o = +k.split('.')[0], ot = otazkaKlice(G, k);
    uspesni(G, k).forEach((t, i) => {
      const zaklad = (ot.body || 1) + (G.nast.rychlost && i === 0 ? 1 : 0);
      b[t] += zaklad * (G.tymy[t].zolik === o ? 2 : 1);
    });
  }
  return b;
}

/** Pořadí s děleným místem; o remíze na prvním místě rozhodne odehraný rozstřel. */
export function poradi(G) {
  const b = body(G);
  const r = G.hotove.R ? G.odpovedi.R || {} : null;
  const cil = G.sada?.rozstrel?.spravne;
  const porovnej = (x, y) => {
    if (x.b !== y.b) return y.b - x.b;
    if (!r) return 0;
    const X = r[x.id], Y = r[y.id];
    if (!X || !Y) return X ? -1 : Y ? 1 : 0;
    return Math.abs(X.v - cil) - Math.abs(Y.v - cil) || X.t - Y.t;
  };
  const s = Object.entries(G.tymy).map(([id, t]) => ({ id, jm: t.jmeno, b: b[id], zolik: t.zolik }))
    .sort((x, y) => porovnej(x, y) || x.jm.localeCompare(y.jm, 'cs'));
  s.forEach((x, i) => { x.misto = i && porovnej(s[i - 1], x) === 0 ? s[i - 1].misto : i + 1; });
  return s;
}

const remizaNaCele = (G) => poradi(G).filter((t) => t.misto === 1);

// ---------- průběh ----------
function otevri(G, ted) { G.faze = 'otazka'; G.start = ted; G.konec = ted + limitOt(G); }
const posledniOt = (G) => G.q >= okruh(G).otazky.length - 1;
const posledniOkruh = (G) => G.o >= G.sada.okruhy.length - 1;
const poOkruhu = (G) => { G.faze = posledniOkruh(G) ? 'scitani' : 'tabulka'; };
const chceRozstrel = (G) => G.sada.rozstrel && !G.hotove.R && remizaNaCele(G).length > 1;

export function popisDalsi(G) {
  if (!G?.sada) return null;
  if (G.pauza) return 'Ukončit pauzu';
  switch (G.faze) {
    case 'lobby': return 'Začít: uvést 1. okruh';
    case 'okruh': return 'Pustit 1. otázku';
    case 'otazka': return 'Uzavřít odpovědi';
    case 'stop': return G.rozstrel || G.nast.odhal === 'hned' ? 'Ukázat správnou odpověď'
      : posledniOt(G) ? 'Projít správné odpovědi' : `Pustit ${G.q + 2}. otázku`;
    case 'odhaleni': return G.rozstrel ? 'Vyhlásit vítěze' : !posledniOt(G) ? `Pustit ${G.q + 2}. otázku`
      : posledniOkruh(G) ? 'Spustit sčítání' : 'Ukázat pořadí';
    case 'kontrola': return !posledniOt(G) ? `Odpověď na ${G.q + 2}. otázku` : posledniOkruh(G) ? 'Spustit sčítání' : 'Ukázat pořadí';
    case 'tabulka': return `Uvést ${G.o + 2}. okruh`;
    case 'scitani': return chceRozstrel(G) ? 'Remíza! Pustit rozstřel' : 'Vyhlásit vítěze';
    default: return null;
  }
}

function dalsi(G, ted) {
  if (!popisDalsi(G)) return false;
  if (G.pauza) { G.pauza = null; return true; }
  G.historie.push({ faze: G.faze, o: G.o, q: G.q, rozstrel: G.rozstrel, hotove: { ...G.hotove } });
  if (G.historie.length > 40) G.historie.shift();
  const odhal = (f) => { G.faze = f; G.hotove[klic(G)] = 1; };
  switch (G.faze) {
    case 'lobby': G.faze = 'okruh'; G.o = 0; G.q = 0; break;
    case 'okruh': G.q = 0; otevri(G, ted); break;
    case 'otazka': G.faze = 'stop'; break;
    case 'stop':
      if (G.rozstrel || G.nast.odhal === 'hned') odhal('odhaleni');
      else if (!posledniOt(G)) { G.q++; otevri(G, ted); }
      else { G.q = 0; odhal('kontrola'); }
      break;
    case 'odhaleni':
      if (G.rozstrel) { G.rozstrel = null; G.faze = 'finale'; }
      else if (!posledniOt(G)) { G.q++; otevri(G, ted); }
      else poOkruhu(G);
      break;
    case 'kontrola': if (!posledniOt(G)) { G.q++; odhal('kontrola'); } else poOkruhu(G); break;
    case 'tabulka': G.o++; G.q = 0; G.faze = 'okruh'; break;
    case 'scitani':
      if (chceRozstrel(G)) { G.rozstrel = remizaNaCele(G).map((t) => t.id); G.odpovedi.R = {}; otevri(G, ted); }
      else G.faze = 'finale';
      break;
  }
  return true;
}

function zpet(G) {
  if (G.pauza) { G.pauza = null; return true; }
  const h = G.historie.pop();
  if (!h) return false;
  Object.assign(G, h);
  // Otázka se po návratu neotevře sama, moderátor případně přidá čas.
  if (G.faze === 'otazka') G.faze = 'stop';
  return true;
}

/** Hlídá konec času. Vrací true, když se něco změnilo. */
export function tik(G, ted) {
  if (G.pauza?.do && ted > G.pauza.do + 600000) { G.pauza = null; return true; }
  if (G.faze === 'otazka' && ted >= G.konec + REZERVA_MS) {
    G.historie.push({ faze: 'otazka', o: G.o, q: G.q, rozstrel: G.rozstrel, hotove: { ...G.hotove } });
    G.faze = 'stop'; return true;
  }
  return false;
}

/** Povely moderátora a správce. */
export function povel(G, p, ted) {
  switch (p.co) {
    // „poz“ brání dvojímu posunu při dvojkliku nebo dvou moderátorech.
    case 'dalsi': return p.poz === pozice(G) && dalsi(G, ted);
    case 'zpet': return p.poz === pozice(G) && zpet(G);
    case 'cas':
      if (G.faze === 'otazka') G.konec += 15000;
      else if (G.faze === 'stop') { G.faze = 'otazka'; G.konec = ted + 15000; }
      else return false;
      return true;
    case 'pauza':
      if (G.faze === 'otazka') return false;
      G.pauza = { text: String(p.text || 'Přestávka').slice(0, 60), do: p.minut ? ted + p.minut * 60000 : null };
      return true;
    case 'uznat': (G.uznane[p.klic] ||= {})[norm(p.text)] = p.ano ? 1 : 0; return true;
    case 'uprav': if (!G.tymy[p.tym]) return false; G.tymy[p.tym].uprava = (G.tymy[p.tym].uprava || 0) + (p.o > 0 ? 1 : -1); return true;
    case 'vyhodit': if (!G.tymy[p.tym]) return false; delete G.tymy[p.tym]; return true;
    default: return false;
  }
}

// ---------- týmy ----------
export const tymKlienta = (G, cid) => Object.keys(G.tymy).find((t) => G.tymy[t].klienti.includes(cid));

export function prihlas(G, cid, jmeno, pin) {
  const mam = tymKlienta(G, cid);
  if (mam) return { id: mam };
  const jm = String(jmeno || '').replace(/\s+/g, ' ').trim().slice(0, 24);
  if (!norm(jm)) return { chyba: 'jmeno' };
  const id = Object.keys(G.tymy).find((t) => norm(G.tymy[t].jmeno) === norm(jm));
  if (id) {
    const t = G.tymy[id];
    if (pin === undefined || pin === '') return { chyba: 'obsazeno' };
    if ((t.pokusy = (t.pokusy || 0) + 1) > 15) return { chyba: 'zamceno' };
    if (String(pin) !== t.pin) return { chyba: 'pin' };
    t.pokusy = 0; t.klienti = [...t.klienti.slice(-3), cid];
    return { id };
  }
  if (Object.keys(G.tymy).length >= MAX_TYMU) return { chyba: 'plno' };
  const nid = nahodne();
  G.tymy[nid] = { jmeno: jm, pin: String(1000 + Math.floor(Math.random() * 9000)), klienti: [cid], uprava: 0, zolik: null };
  return { id: nid };
}

export function odpovez(G, tym, k, v, ted) {
  if (!G.tymy[tym] || G.faze !== 'otazka' || k !== klic(G) || ted > G.konec + REZERVA_MS) return false;
  if (G.rozstrel && !G.rozstrel.includes(tym)) return false;
  const ot = otazka(G);
  if (ot.typ === 'abcd') { if (!Number.isInteger(v) || v < 0 || v >= ot.moznosti.length) return false; }
  else if (ot.typ === 'odhad') { v = cislo(v); if (v === null) return false; }
  else { v = String(v ?? '').trim().slice(0, 80); if (!v) return false; }
  const sada = (G.odpovedi[k] ||= {});
  if (sada[tym]?.v === v) return true;
  sada[tym] = { v, t: ted - G.start };
  return true;
}

export function vsadZolika(G, tym) {
  const t = G.tymy[tym];
  if (!t || !G.nast.zolik || G.faze !== 'okruh' || t.zolik !== null) return false;
  t.zolik = G.o; return true;
}

// ---------- co kdo vidí ----------
/** Veřejný stav pro mobily a projekce. Správnou odpověď obsahuje až po odhalení. */
export function verejny(G, ted) {
  if (!G?.sada) return { faze: 'nic', tymy: [] };
  const tajne = G.faze === 'scitani' || (G.rozstrel && G.faze !== 'finale');
  const odp = G.odpovedi[klic(G)] || {};
  const S = {
    hra: G.hra, faze: G.faze, nazev: G.sada.nazev, zolik: G.nast.zolik,
    tymy: poradi(G).map((t) => ({
      id: t.id, jm: t.jm, b: tajne ? null : t.b, misto: tajne ? null : t.misto, od: odp[t.id] ? 1 : 0, z: t.zolik === G.o ? 1 : 0,
    })),
  };
  if (tajne) S.tymy.sort((a, b) => a.jm.localeCompare(b.jm, 'cs'));
  if (G.faze === 'finale' && G.sada.konce) {
    const celkem = G.sada.okruhy.flatMap((o) => o.otazky).reduce((a, x) => a + (x.body || 1), 0), z = G.sada.konce;
    S.konce = z.map((k) => k.text);
    for (const t of S.tymy) { const i = z.findIndex((k) => (t.b / celkem) * 100 >= k.od); t.k = i < 0 ? z.length - 1 : i; }
  }
  if (G.pauza) S.pauza = { text: G.pauza.text, zbyva: G.pauza.do ? Math.max(0, G.pauza.do - ted) : null };
  if (G.faze !== 'lobby') {
    const o = okruh(G);
    S.okruh = { ...(G.faze === 'okruh' && { pribeh: o.pribeh }), i: G.o, z: G.sada.okruhy.length, nazev: o.nazev, otazek: o.otazky.length, bodu: o.otazky.reduce((a, x) => a + (x.body || 1), 0) };
  }
  if (['otazka', 'stop', 'odhaleni', 'kontrola'].includes(G.faze)) {
    const ot = otazka(G), k = klic(G);
    S.ot = { k, i: G.q, typ: ot.typ, kdy: ot.kdy, text: ot.text, moznosti: ot.moznosti, jednotka: ot.jednotka, body: ot.body || 1, obr: !!ot.obrazek };
    if (G.rozstrel) S.rozstrel = G.rozstrel;
    if (G.faze === 'otazka') { S.zbyva = Math.max(0, G.konec - ted); S.celkem = Math.max(limitOt(G), G.konec - G.start); }
    if (G.faze === 'odhaleni' || G.faze === 'kontrola') {
      S.spravne = ot.typ === 'text' ? [].concat(ot.spravne)[0] : ot.spravne;
      S.vysvetleni = ot.vysvetleni;
      S.ok = uspesni(G, k);
      if (ot.typ === 'abcd') S.pocty = ot.moznosti.map((_, i) => Object.entries(odp).filter(([t, a]) => G.tymy[t] && a.v === i).length);
      if (ot.typ === 'odhad') S.tipy = Object.entries(odp).filter(([t]) => G.tymy[t]).map(([t, a]) => ({ jm: G.tymy[t].jmeno, v: a.v }))
        .sort((a, b) => Math.abs(a.v - ot.spravne) - Math.abs(b.v - ot.spravne)).slice(0, 5);
    }
  }
  return S;
}

/** Stav pro moderátora: včetně správné odpovědi, poznámky a odpovědí týmů. */
export function moderatorsky(G, ted) {
  const S = verejny(G, ted);
  if (!G?.sada) return { S };
  const M = { S, poz: pozice(G), dalsi: popisDalsi(G), zpet: G.historie.length > 0, okruhy: G.sada.okruhy.map((o) => o.nazev) };
  const b = body(G);
  M.tymy = Object.entries(G.tymy).map(([id, t]) => ({ id, jm: t.jmeno, b: b[id], pin: t.pin, uprava: t.uprava || 0, zolik: t.zolik }))
    .sort((a, c) => c.b - a.b || a.jm.localeCompare(c.jm, 'cs'));
  if (S.ot) {
    const ot = otazka(G), k = klic(G), ok = new Set(uspesni(G, k));
    const text = (v) => (ot.typ === 'abcd' ? 'ABCDEF'[v] : String(v));
    M.spravne = ot.typ === 'abcd' ? `${'ABCDEF'[ot.spravne]}: ${ot.moznosti[ot.spravne]}` : [].concat(ot.spravne).join(' / ') + (ot.jednotka ? ` ${ot.jednotka}` : '');
    M.poznamka = ot.poznamka; M.vysvetleni = ot.vysvetleni;
    M.odpovedi = Object.entries(G.odpovedi[k] || {}).filter(([t]) => G.tymy[t]).map(([t, a]) => ({ jm: G.tymy[t].jmeno, v: text(a.v), ok: ok.has(t) }));
    if (ot.typ === 'text') M.uznavani = true;
    M.klic = k;
  }
  if (!G.rozstrel) {
    const n = G.faze === 'okruh' ? okruh(G).otazky[0] : ['stop', 'odhaleni'].includes(G.faze) && !posledniOt(G) ? okruh(G).otazky[G.q + 1] : null;
    if (n) M.pristi = n.text;
  }
  return M;
}
