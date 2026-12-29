import { klient, cistyKod, peknyKod, povoleny } from './spojeni.js?v=2.5';
import { h, $, pullitr, carky, qr, adresa, bdeni, bodu, jmeni, penizky, tymu, cisloCz, cas, DEMO } from './ui.js?v=2.5';

const P = $('.platno'), hlava = $('header', P), hl = $('main', P), kod = cistyKod(location.hash.slice(1));
let S = null, pohled = 'auto', cislo = null, obrazky = {}, podpis = '', spoj = {}, K, zvuk = null;

function pip(f, d = .12, v = .15) {
  if (!zvuk) return; const o = zvuk.createOscillator(), g = zvuk.createGain(), t = zvuk.currentTime;
  o.frequency.value = f; o.type = 'triangle'; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(zvuk.destination); o.start(t); o.stop(t + d);
}
const zvukTl = h('button', { onclick: () => { zvuk = zvuk ? null : new AudioContext(); zvukTl.textContent = zvuk ? 'Vypnout zvuk' : 'Zapnout zvuk'; pip(880); } }, 'Zapnout zvuk');
const ovl = h('div', { class: 'ovl' }, h('button', { onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) }, 'Celá obrazovka'), zvukTl);
P.append(ovl);
// Tlačítka i kurzor se ukážou jen při pohybu myši, aby nerušily na plátně.
let klid; const ukaz = () => { ovl.classList.add('jo'); P.style.cursor = ''; clearTimeout(klid); klid = setTimeout(() => { ovl.classList.remove('jo'); P.style.cursor = 'none'; }, 3000); };
addEventListener('pointermove', ukaz); ukaz();

const vstup = () => qr(adresa('index.html', kod));
const web = () => (location.host + location.pathname).replace(/platno\.html$/, '').replace(/\/$/, '');
const vstupenka = (text) => h('div', { class: 'vstup' }, vstup(), h('div', {}, h('h1', {}, text), h('p', { class: 'velka' }, 'Naskenujte kód a pojmenujte tým. Jeden telefon na stůl.'), h('p', { class: 'kodik' }, peknyKod(kod)), h('p', { class: 'tlum' }, web()),
  S?.tymy.length ? h('div', { class: 'jmena', style: 'margin-top:3vmin' }, S.tymy.map((t) => h('span', {}, t.jm))) : null));

function listky(tymy, finale) {
  const n = tymy.length, sl = n <= 7 ? 1 : n <= 16 ? 2 : n <= 30 ? 3 : 4, fs = n <= 5 ? 4.6 : n <= 7 ? 3.9 : n <= 16 ? 3.4 : n <= 30 ? 2.6 : 2.1;
  const vzad = (i) => (finale ? (i < 3 ? (Math.min(n, 3) - i) * 1.6 : 0) : Math.min(i * .06, 1));
  return h('div', { class: 'listky nastup', style: `--sl:${sl};--fs:${finale && S.konce && n > 5 ? fs * .82 : fs}vmin` }, tymy.map((t, i) => h('div', { class: 'listek', style: `--i:${vzad(i)}` }, h('span', { class: 'misto' }, t.misto + '.'), h('span', { class: 'jm' }, t.jm), t.zv ? sl < 3 && h('small', {}, `radost ${t.zv.r}, majetek ${penizky(jmeni(t.zv))}`) : sl < 3 && carky(t.b, sl === 1 ? 40 : 20), h('b', {}, t.b))));
}
const sklenice = () => { const g = pullitr(); g.nastav(S.konec - Date.now(), S.celkem); g.addEventListener('vterina', (e) => { if (e.detail <= 5 && e.detail > 0) pip(660); if (e.detail === 0) pip(330, .7, .3); }); return g; };

function otazka() {
  const o = S.ot, odhal = 'spravne' in S, ven = [];
  if (o.kdy && !S.rozstrel) ven.push(h('p', { class: 'kdy' }, o.kdy));
  ven.push(h('div', { class: 'zadani' }, S.faze === 'otazka' && sklenice(), h('h1', { class: o.text.length > 90 || o.obr ? 'dlouha' : '' }, S.nasledky ? 'Jak to dopadlo' : o.text), o.obr && obrazky[o.k] && h('img', { class: 'fotka', src: obrazky[o.k], alt: '' })));
  if (o.typ === 'volba') {
    ven.push(h('div', { class: 'mrizka' + (S.nasledky ? ' nasl' : '') }, o.moznosti.map((m, i) => h('div', { class: S.nasledky && !S.pocty[i] && S.pocty.some(Boolean) ? 'nikdo' : '' }, h('span', { class: 'tacek' }, 'ABCDEF'[i]), h('span', {}, m, S.nasledky && h('small', {}, S.nasledky[i])), S.pocty && h('span', { class: 'pocet' }, S.pocty[i] + '×')))));
    if (!S.nasledky) ven.push(h('p', { class: 'velka tlum', id: 'odpovedelo' }, ''));
    return ven;
  }
  if (o.typ === 'abcd') ven.push(h('div', { class: 'mrizka' + (odhal ? ' odhal' : '') }, o.moznosti.map((m, i) => h('div', { class: odhal && S.spravne === i ? 'dobre' : '' }, h('span', { class: 'tacek' }, 'ABCDEF'[i]), m, S.pocty && h('span', { class: 'pocet' }, S.pocty[i] + '×')))));
  else if (odhal) {
    ven.push(h('p', { class: 'odpoved' }, `${cisloCz(S.spravne)} ${o.jednotka || ''}`));
    if (S.tipy?.length) ven.push(h('p', { class: 'velka' }, 'Nejblíž: ' + S.tipy.slice(0, 3).map((t) => `${t.jm} (${cisloCz(t.v)})`).join(', ')));
  } else ven.push(h('p', { class: 'velka tlum' }, o.typ === 'odhad' ? 'Tipněte si číslo. Boduje nejbližší tip.' : 'Odpověď napište do telefonu.'));
  if (odhal) ven.push(S.vysvetleni && h('p', { class: 'velka' }, S.vysvetleni), o.typ !== 'odhad' && h('p', { class: 'velka tlum' }, S.ok.length ? `Správně: ${S.ok.length > 8 ? tymu(S.ok.length) : S.ok.map((i) => S.tymy.find((t) => t.id === i)?.jm).join(', ')}` : 'Tentokrát nikdo.'));
  else ven.push(h('p', { class: 'velka tlum', id: 'odpovedelo' }, ''));
  return ven;
}

function obsah() {
  if (!S) return [h('h1', {}, 'Čekám na pořadatele'), h('p', { class: 'velka' }, 'Plátno se rozsvítí samo, jakmile správce otevře svůj panel.')];
  if (pohled === 'qr' || S.faze === 'nic') return [vstupenka(S.nazev || 'Hospodský kvíz')];
  if (pohled === 'cas') return [h('div', { class: 'celyus' }, S.faze === 'otazka' ? sklenice() : h('h1', { class: 'obr', style: 'text-align:center' }, S.pauza?.text || S.okruh?.nazev || S.nazev))];
  if (pohled === 'zebricek' && S.faze !== 'finale') return S.tymy[0]?.b === null ? [h('h1', { class: 'obr' }, 'Sčítáme čárky…')] : [h('h1', {}, 'Průběžné pořadí'), listky(S.tymy)];
  if (S.pauza) return [h('h1', { class: 'obr' }, S.pauza.text), h('p', { class: 'velka', id: 'pauza' }, '')];
  switch (S.faze) {
    case 'lobby': return [vstupenka(S.nazev)];
    case 'okruh': return [h('p', { class: 'velka tlum' }, `${S.okruh.i + 1}. ${S.zivot ? 'kapitola' : 'okruh'} z ${S.okruh.z}`), h('h1', { class: 'obr' }, S.okruh.nazev), S.okruh.pribeh && h('p', { class: 'pribeh' }, S.okruh.pribeh), S.zivot ? h('p', { class: 'velka tlum' }, 'Každý tým má svého Jardu. Počítají se peníze i radost.') : h('p', { class: 'velka' }, `Ve hře je ${bodu(S.okruh.bodu)}.${S.zolik ? ' Teď můžete v telefonu vsadit žolíka, body se zdvojnásobí.' : ''}`), h('div', { class: 'jmena', id: 'zolici' })];
    case 'vypraveni': return [h('p', { class: 'kdy' }, S.uvod.kdy), h('h1', { class: 'obr' }, S.uvod.titulek), S.uvod.fakt && h('p', { class: 'pribeh' }, S.uvod.fakt), h('p', { class: 'velka tlum' }, 'Poslouchejte moderátora, za chvíli rozhodujete.')];
    case 'dejiny': { const d = S.dejiny; return [h('p', { class: 'kdy' }, `${d.kdy.split(',')[0]}: co se tehdy dělo`), h('h1', { class: 'obr' }, d.nazev), d.cislo && h('p', { class: 'cislo' }, d.cislo), h('p', { class: 'pribeh' }, d.text), d.lekce && h('p', { class: 'lekce' }, h('b', {}, 'Co si z toho vzít: '), d.lekce)]; }
    case 'tabulka': return [h('h1', {}, 'Průběžné pořadí'), listky(S.tymy)];
    case 'scitani': return [h('h1', { class: 'obr' }, 'Sčítáme čárky…')];
    case 'finale': return [h('h1', {}, 'Konečné pořadí'), listky(S.tymy, true), S.konce && S.tymy.length > 0 && S.tymy.length <= 16 && h('p', { class: 'pribeh' }, `${S.tymy[0].jm}: ${S.konce[S.tymy[0].k]}`)];
    default: return otazka();
  }
}

function kresli() {
  const p = JSON.stringify([S?.hra, S?.faze, S?.ot?.k, S?.uvod, S?.dejiny, !!S?.nasledky, S?.pocty, S?.spravne, S?.ok, !!S?.pauza, pohled, !!obrazky[S?.ot?.k], S?.faze === 'otazka' && Math.round(S.konec / 3000), (pohled !== 'auto' || ['lobby', 'nic', 'tabulka', 'finale'].includes(S?.faze)) && S?.tymy.map((t) => [t.jm, t.b])]);
  if (p !== podpis) { podpis = p; hl.replaceChildren(...obsah().filter(Boolean)); }
  hlava.replaceChildren(h('span', {}, S?.nazev || 'Hospodský kvíz'), ((S?.uvod || S?.dejiny) && pohled === 'auto' && h('span', {}, S.okruh.nazev)) || '', S?.ot && pohled === 'auto' && h('span', {}, S.rozstrel ? 'Rozstřel o první místo' : S.zivot ? S.okruh.nazev : `${S.okruh.nazev}, otázka ${S.ot.i + 1} z ${S.okruh.otazek}`) || '', h('span', { class: 'pravo stav ' + (spoj.hostitel ? '' : spoj.uzly ? 'cast' : 'ne') }, spoj.hostitel ? (cislo ? `Plátno ${cislo}` : '') : 'Obnovuji spojení'));
  const o = $('#odpovedelo'); if (o) { const od = S.tymy.filter((t) => t.od).length, z = S.rozstrel ? S.rozstrel.length : S.tymy.length; o.textContent = S.faze === 'stop' ? 'Odpovědi jsou uzavřené.' : `Odpovědělo ${od} z ${z}`; }
  const z = $('#zolici'); if (z) z.replaceChildren(...S.tymy.filter((t) => t.z).map((t) => h('span', {}, 'Žolík: ' + t.jm)));
}
setInterval(() => { const p = $('#pauza'); if (p) p.textContent = S?.pauzaDo ? (S.pauzaDo > Date.now() ? `Pokračujeme za ${cas(S.pauzaDo - Date.now())}` : 'Hned pokračujeme') : 'Za chvíli pokračujeme'; }, 300);

if (kod.length !== 8 || (!DEMO && !povoleny(kod))) hl.replaceChildren(h('h1', {}, 'Chybí kód kvízu'), h('p', {}, 'Otevři projekci odkazem ze správy.'));
else {
  kresli(); bdeni();
  K = await klient(kod, 'platno', { takt: 5000, ahoj: () => ({}), zmena: (s) => { spoj = s; kresli(); }, prijem: (z) => {
    if (z.t === 'stav') {
      const drive = S?.faze + (S?.ot?.k || ''); S = z.S;
      if (S.zbyva !== undefined) S.konec = Date.now() + S.zbyva;
      if (S.pauza?.zbyva) S.pauzaDo = Date.now() + S.pauza.zbyva;
      if (S.faze + (S.ot?.k || '') !== drive) { if (S.faze === 'otazka') pip(520, .3); if ('spravne' in S || S.nasledky || S.dejiny) { pip(660, .15); setTimeout(() => pip(880, .35), 140); } if (S.ot?.obr && !obrazky[S.ot.k]) setTimeout(() => { if (S.ot?.obr && !obrazky[S.ot.k]) K.posli({ t: 'obr?', k: S.ot.k }); }, 2500); }
    } else if (z.t === 'obr') obrazky = { [z.k]: z.data };
    else if (z.t === 'platno') { pohled = z.pohled; cislo = z.cislo; }
    kresli();
  } });
}
