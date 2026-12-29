// Demo na jedné stránce: skutečné stránky kvízu v rámech, vlastní oddělená hra a čtyři cvičné týmy.
import { noveKlice, kodSpravce } from './spojeni.js?v=2.3';
import { h, $, qr } from './ui.js?v=2.3';

const sada = new URLSearchParams(location.search).get('sada')?.match(/^(jarda|zivot)$/) ? 'jarda' : 'demo';
const uzel = new URLSearchParams(location.search).get('uzel'), Q = (ja) => `?demo=1${ja ? `&ja=${ja}` : ''}${uzel ? `&uzel=${encodeURIComponent(uzel)}` : ''}`;
let klice; try { klice = JSON.parse(localStorage.getItem('kviz.demo.klice')); } catch {}
if (!klice?.token) localStorage.setItem('kviz.demo.klice', JSON.stringify((klice = await noveKlice())));
const kod = await kodSpravce(klice);
const ram = (t, src, c) => h('figure', { class: c }, h('figcaption', {}, t), h('iframe', { src, title: t, allow: 'fullscreen; screen-wake-lock; clipboard-write' }));
const muj = new URL('./' + Q() + '#' + kod, location.href).href;
$('.demo > header').replaceChildren(h('h1', {}, 'Vyzkoušej si kvíz'), h('p', {}, 'Pojmenuj tým v telefonu vpravo a pak klikej na žluté tlačítko moderátora. Další týmy hrají samy.'),
  h('a', { class: 'tl', href: sada === 'jarda' ? 'demo.html' : 'demo.html?sada=jarda' }, sada === 'jarda' ? 'Zkusit krátkou sadu Peníze na tácku' : 'Zkusit příběh Jarda, rozhodni se!'),
  h('button', { class: 'tichy', onclick: () => { for (const k of ['hra', 'hra.sada', 'sady', 'vestavene', 'nastaveni']) localStorage.removeItem('kviz.demo.' + k); location.reload(); } }, 'Začít znovu'));
$('.stul').replaceChildren(
  h('div', { class: 'vlevo' }, ram('Plátno', 'platno.html' + Q('p') + '#' + kod, 'f-platno'), ram('Správce', 'admin.html' + Q() + '&sada=' + sada, 'f-sprava')),
  ram('Telefon moderátora', 'moderator.html' + Q('m') + '#' + kod + '.' + klice.token, 'f-mobil'),
  h('div', { class: 'vlevo', style: 'grid-column:auto' }, ram('Telefon tvého týmu', 'index.html' + Q('h') + '#' + kod, 'f-mobil'), h('div', {}, h('p', { class: 'tlum', style: 'margin-bottom:.6rem' }, 'Nebo se přidej vlastním telefonem:'), h('div', { style: 'max-width:11rem' }, qr(muj)))));
