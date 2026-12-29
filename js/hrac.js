import { klient, cistyKod, peknyKod, povoleny } from './spojeni.js?v=2.5';
import { h, $, pullitr, carky, bdeni, bodu, jmeni, penizky, cisloCz, hlaska, DEMO } from './ui.js?v=2.5';

const hlava = $('.hrac > header'), hl = $('.hrac main');
const kod = cistyKod(location.hash.slice(1));
addEventListener('hashchange', () => location.reload());

let K, S = null, ja = null, chyba = null, prihlasuji = 0, zadane = '', koncept = {}, moje = {}, obrazky = {}, podpis = '', spoj = { uzly: 0, hostitel: false }, nepotvrzeno = null, sviti;

function zadejKod() {
  hlava.replaceChildren();
  const i = h('input', { class: 'kod', placeholder: 'ABCD-1234', autocomplete: 'off', autocapitalize: 'characters', 'aria-label': 'Kód kvízu', maxlength: 9 });
  hl.replaceChildren(h('h1', {}, 'Hospodský kvíz'), h('p', {}, 'Naskenuj QR kód ze stolu nebo z plátna. Když to nejde, opiš kód.'),
    h('form', { onsubmit: (e) => { e.preventDefault(); const k = cistyKod(i.value); k.length === 8 ? (location.hash = k) : hlaska('Kód má 8 znaků', true); } }, i, h('button', { class: 'hl' }, 'Vstoupit')),
    h('p', { class: 'tlum' }, 'Pořádáš kvíz? ', h('a', { href: 'admin.html' + location.search }, 'Otevři správu'), ' nebo ', h('a', { href: 'demo.html' }, 'zkus demo'), '.'));
}

const vHre = () => ja && S?.tymy.some((t) => t.id === ja.id);
function kresliHlavu() {
  const z = !spoj.uzly ? ['ne', 'Připojuji se'] : !spoj.hostitel ? ['cast', 'Čekám na pořadatele'] : ['', 'Připojeno'];
  hlava.replaceChildren(h('strong', {}, vHre() ? ja.jm : 'Hospodský kvíz'), h('span', { class: 'stav ' + z[0] }, z[1]));
}

function prihlaseni() {
  const pin = chyba === 'obsazeno' || chyba === 'pin';
  const T = { obsazeno: 'Tenhle název už někdo má. Jste to vy? Zadejte PIN z původního telefonu, nebo zvolte jiný název.', pin: 'PIN nesedí.', jmeno: 'Zadejte název týmu.', plno: 'Kvíz je plný, další tým už se nevejde.', zamceno: 'Moc pokusů o PIN. Zeptejte se moderátora.' };
  const i = h('input', { placeholder: 'Název týmu', maxlength: 24, value: zadane, 'aria-label': 'Název týmu', autocomplete: 'off', oninput: (e) => { zadane = e.target.value; } });
  const p = pin && h('input', { placeholder: 'PIN týmu', inputmode: 'numeric', maxlength: 4, 'aria-label': 'PIN týmu', autocomplete: 'off' });
  return [h('h1', {}, 'Jak si budete říkat?'), h('p', { class: 'tlum' }, 'Za celý stůl stačí jeden telefon.'),
    h('form', { onsubmit: (e) => { e.preventDefault(); if (!zadane.trim()) return hlaska('Zadejte název týmu', true); prihlasuji = Date.now(); K.posli({ t: 'prihlas', jm: zadane, pin: p ? p.value.trim() : undefined }); setTimeout(() => { if (!vHre() && !chyba) hlaska('Zatím bez odezvy, zkuste to znovu', true); }, 5000); } },
      i, p, chyba && h('p', { role: 'alert' }, T[chyba]), h('button', { class: 'hl' }, 'Jdeme hrát'))];
}

const tabulka = () => h('div', { class: 'papir' }, h('ol', { class: 'ucet' }, S.tymy.map((t) => h('li', { class: t.id === ja.id && 'ja' }, h('span', { class: 'misto' }, t.misto + '.'), h('span', { class: 'jm' }, t.jm, t.zv && h('small', {}, `radost ${t.zv.r}, ${penizky(jmeni(t.zv))}`)), !t.zv && carky(t.b, 15), h('b', {}, t.b)))));

// Jak se daří našemu Jardovi. Před rozhodnutím stručně, po něm celé.
function ucet(cele) {
  const m = S.tymy.find((t) => t.id === ja.id), z = m?.zv; if (!z) return null;
  if (!cele) return h('p', { class: 'mame' }, z.u < 0 ? 'Dluh ' : 'V kapse ', h('b', {}, penizky(Math.abs(z.u), S.mena)), z.a > 0 && [', akcie ', h('b', {}, penizky(z.a, S.mena))], ', radost ', h('b', {}, z.r));
  const r = (a, b) => h('div', {}, h('dt', {}, a), h('dd', {}, b));
  return h('dl', { class: 'papir jarduv' }, r(z.u < 0 ? 'Dluh' : 'Úspory', penizky(Math.abs(z.u), S.mena)), z.a > 0 && r('Akcie', penizky(z.a, S.mena)), z.b > 0 && r('Podíl bytu', penizky(z.b, S.mena)), r('Body za peníze', z.p), r('Body za radost', z.r), h('div', { class: 'celkem' }, h('dt', {}, 'Celkem'), h('dd', {}, bodu(m.b))), z.d && h('p', {}, 'Jarda má dluh a špatně spí. Tři body radosti pryč.'));
}

function posliOdpoved(k, v) {
  moje[k] = v; nepotvrzeno = { t: 'odpoved', k, v, kdy: Date.now() }; K.posli(nepotvrzeno); navigator.vibrate?.(20); kresli(true);
}
setInterval(() => { if (nepotvrzeno && S?.faze === 'otazka' && Date.now() - nepotvrzeno.kdy > 1800) { nepotvrzeno.kdy = Date.now(); K.posli(nepotvrzeno); } }, 600);

const potvrzeni = (k) => h('p', { role: 'status' }, moje[k] === undefined ? '' : nepotvrzeno?.k === k ? 'Odesílám…' : 'Máme to. Do konce času můžete odpověď změnit.');

function otazka() {
  const o = S.ot, hraje = !S.rozstrel || S.rozstrel.includes(ja.id), otevreno = S.faze === 'otazka' && hraje, m = moje[o.k];
  const ven = [h('p', { class: 'tlum' }, S.rozstrel ? 'Rozstřel o první místo' : S.zivot ? S.okruh.nazev : `${S.okruh.nazev}, otázka ${o.i + 1} z ${S.okruh.otazek}${o.body > 1 ? `, za ${bodu(o.body)}` : ''}`), o.kdy && !S.rozstrel && h('p', { class: 'kdy' }, o.kdy)];
  let sklo; if (S.faze === 'otazka') { sklo = pullitr(); sklo.nastav(S.konec - Date.now(), S.celkem); }
  ven.push(h('div', { class: 'zadani' }, sklo, h('h2', {}, o.text)));
  if (o.obr) ven.push(obrazky[o.k] ? h('img', { class: 'fotka', src: obrazky[o.k], alt: 'Obrázek k otázce' }) : h('p', { class: 'tlum' }, 'Načítám obrázek…'));
  if (!hraje) return [...ven, h('p', {}, 'Tuhle otázku hrají jen týmy, které mají na prvním místě stejně bodů. Držte palce.')];
  const odhal = 'spravne' in S;
  if (o.typ === 'volba' && S.nasledky) {
    const v = m ?? S.bez;
    return [...ven, h('div', { class: 'vysledek' }, h('strong', {}, m === undefined ? 'Nerozhodli jste se, rozhodla rodina' : o.moznosti[m]), v !== undefined && h('p', {}, S.nasledky[v]), m === undefined && h('p', { class: 'tlum' }, 'Za váhání bod radosti dolů.')), ucet(true)];
  }
  if (o.typ === 'volba' && S.faze === 'otazka') ven.push(ucet());
  if (o.moznosti) ven.push(h('div', { class: 'moznosti' }, o.moznosti.map((x, i) => h('button', { disabled: !otevreno, class: [m === i && 'moje', odhal && S.spravne === i && 'dobre'].filter(Boolean).join(' '), 'aria-pressed': String(m === i), onclick: () => posliOdpoved(o.k, i) }, h('span', { class: 'tacek' }, 'ABCDEF'[i]), x))));
  else if (otevreno) {
    const i = h('input', { value: koncept[o.k] ?? m ?? '', inputmode: o.typ === 'odhad' ? 'decimal' : 'text', maxlength: 80, autocomplete: 'off', placeholder: o.typ === 'odhad' ? `Váš tip${o.jednotka ? ` (${o.jednotka})` : ''}` : 'Vaše odpověď', 'aria-label': 'Odpověď', oninput: (e) => { koncept[o.k] = e.target.value; } });
    ven.push(h('form', { onsubmit: (e) => { e.preventDefault(); const v = i.value.trim(); if (!v) return; if (o.typ === 'odhad' && !/^-?[\d\s\u00a0]+([.,]\d+)?$/.test(v)) return hlaska('Napište jen číslo', true); i.blur(); posliOdpoved(o.k, v); } }, i, h('button', { class: 'hl' }, m === undefined ? 'Odeslat' : 'Změnit odpověď')));
    if (m !== undefined) ven.push(h('p', {}, 'Odesláno: ', h('b', {}, m)));
  }
  if (S.faze === 'otazka') ven.push(potvrzeni(o.k));
  else if (S.faze === 'stop') ven.push(h('p', { class: 'vysledek' }, m === undefined ? 'Čas vypršel, tentokrát bez odpovědi.' : ['Odpovědi jsou uzavřené.', !o.moznosti && h('span', {}, ' Vaše: ', h('b', {}, m))]));
  if (odhal) {
    const ok = S.ok.includes(ja.id);
    ven.push(h('div', { class: 'papir vysledek' }, h('strong', {}, ok ? 'Čárka pro vás!' : m === undefined ? 'Bez odpovědi' : 'Tady nic'), o.typ !== 'abcd' && h('p', {}, 'Správně: ', h('b', {}, `${cisloCz(S.spravne)} ${o.jednotka || ''}`)), o.typ !== 'abcd' && m !== undefined && h('p', {}, 'Vaše odpověď: ' + m), S.vysvetleni && h('p', {}, S.vysvetleni)));
  }
  return ven;
}

function obsah() {
  if (!S) return [h('h1', {}, 'Hledám váš kvíz'), h('p', {}, `Kód ${peknyKod(kod)}. Kvíz se objeví, jakmile ho pořadatel spustí.`), h('a', { href: location.pathname + location.search }, 'Zadat jiný kód')];
  if (S.faze === 'nic') return [h('h1', {}, 'Za chvíli začínáme'), h('p', {}, 'Pořadatel ještě chystá otázky.')];
  if (!vHre()) return Date.now() - prihlasuji < 4000 && ja && !chyba ? [h('p', {}, 'Přihlašuji…')] : prihlaseni();
  if (S.pauza) return [h('h1', {}, S.pauza.text), h('p', {}, 'Doplňte pití, za chvíli pokračujeme.')];
  switch (S.faze) {
    case 'lobby': return [h('h1', {}, 'Jste ve hře'), h('p', {}, 'Otázky uvidíte tady i na plátně. Za chvíli začínáme.'), h('p', { class: 'tlum' }, 'Kdyby se vybil telefon, na jiném se přihlásíte stejným názvem a PINem ', h('b', {}, ja.pin), '.')];
    case 'okruh': {
      const vsazen = ja.zolik;
      return [h('p', { class: 'tlum' }, `${S.okruh.i + 1}. ${S.zivot ? 'kapitola' : 'okruh'} z ${S.okruh.z}`), h('h1', {}, S.okruh.nazev), S.okruh.pribeh && h('p', { class: 'pribeh' }, S.okruh.pribeh), S.zivot ? h('p', {}, 'Tohle je váš Jarda. Rozhodujete za něj a počítají se mu peníze i radost.') : h('p', {}, `Otázek: ${S.okruh.otazek}. Ve hře je ${bodu(S.okruh.bodu)}.`),
        S.zolik && (vsazen === S.okruh.i ? h('p', {}, h('b', {}, 'Žolík vsazen. V tomto okruhu máte body dvakrát.')) : vsazen === null && [h('p', {}, 'Věříte si? Žolík zdvojnásobí body z celého okruhu. Máte jen jednoho.'), h('button', { onclick: () => K.posli({ t: 'zolik' }) }, 'Vsadit žolíka na tento okruh')])];
    }
    case 'vypraveni': return [h('p', { class: 'kdy' }, S.uvod.kdy), h('h1', {}, S.uvod.titulek), S.uvod.fakt && h('p', { class: 'pribeh' }, S.uvod.fakt), ucet(), h('p', { class: 'tlum' }, 'Moderátor vypráví. Za chvíli se tu objeví možnosti.')];
    case 'dejiny': { const d = S.dejiny; return [h('p', { class: 'kdy' }, d.kdy.split(',')[0]), h('h1', {}, d.nazev), d.cislo && h('p', { class: 'cislo' }, d.cislo), h('p', {}, d.text), d.lekce && h('p', { class: 'lekce' }, h('b', {}, 'Co si z toho vzít: '), d.lekce)]; }
    case 'tabulka': return [h('h1', {}, 'Průběžné pořadí'), tabulka()];
    case 'scitani': return [h('h1', {}, 'Sčítáme čárky'), h('p', {}, 'Sledujte plátno.')];
    case 'finale': { const m = S.tymy.find((t) => t.id === ja.id); return [h('h1', {}, m.misto === 1 ? 'Vyhráli jste!' : `Konečné ${m.misto}. místo`), S.konce && h('p', { class: 'pribeh' }, S.konce[m.k]), ucet(true), tabulka()]; }
    default: return otazka();
  }
}

function kresli(sila) {
  kresliHlavu();
  // Při psaní odpovědi se obrazovka nesmí překreslit pod rukama, proto jen při skutečné změně.
  const t = vHre(), p = JSON.stringify([S?.hra, S?.faze, S?.ot?.k, !!S?.pauza, S?.uvod?.k, S?.dejiny?.k, !!S?.nasledky, S?.zivot && S.tymy.find((t) => t.id === ja?.id)?.zv, S?.spravne, S?.ok, t, ja?.zolik, chyba, !!obrazky[S?.ot?.k], ['tabulka', 'finale'].includes(S?.faze) && S.tymy, S?.faze === 'otazka' && Math.round(S.konec / 3000)]);
  if (!sila && p === podpis) return;
  const zam = document.activeElement?.tagName === 'INPUT' && document.activeElement.getAttribute('aria-label'), kde = zam && document.activeElement.selectionStart;
  podpis = p; hl.className = S?.ot && t && !S.pauza && ['otazka', 'stop', 'odhaleni', 'kontrola'].includes(S.faze) ? 'ot' : '';
  hl.replaceChildren(...obsah().flat(3).filter(Boolean));
  if (zam) { const i = hl.querySelector(`input[aria-label="${zam}"]`); if (i) { i.focus(); try { i.setSelectionRange(kde, kde); } catch {} } }
}

if (kod.length !== 8) zadejKod();
else if (!DEMO && !povoleny(kod)) hl.replaceChildren(h('h1', {}, 'Tenhle kvíz tu neběží'), h('p', {}, 'Zkontroluj kód u pořadatele.'), h('a', { href: location.pathname }, 'Zadat jiný kód'));
else {
  kresli(); bdeni();
  K = await klient(kod, 'hrac', {
    ahoj: () => ({}),
    zmena: (s) => { spoj = s; kresliHlavu(); },
    prijem: (z) => {
      if (z.t === 'stav') {
        if (z.S.zbyva !== undefined) z.S.konec = Date.now() + z.S.zbyva;
        if (S && S.hra !== z.S.hra) { moje = {}; koncept = {}; nepotvrzeno = null; obrazky = {}; }
        if (z.S.faze !== 'otazka') nepotvrzeno = null;
        S = z.S;
        if (S.ot?.obr && !obrazky[S.ot.k] && sviti !== S.ot.k) { sviti = S.ot.k; setTimeout(() => { if (!obrazky[sviti]) K.posli({ t: 'obr?', k: sviti }); }, 2500 + Math.random() * 1500); }
      } else if (z.t === 'obr') { obrazky = { [z.k]: z.data }; }
      else if (z.t === 'tym') { chyba = null; ja = z.tym; if (z.odp) { moje[z.odp.k] = z.odp.v; if (nepotvrzeno?.k === z.odp.k) nepotvrzeno = null; } return kresli(true); }
      else if (z.t === 'chyba') { chyba = z.chyba; return kresli(true); }
      kresli();
    },
  });
}
