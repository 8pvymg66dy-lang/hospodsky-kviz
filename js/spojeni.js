// Spojení bez vlastního serveru. Hru řídí prohlížeč správce, zprávy roznášejí
// veřejné MQTT uzly (nastavení v config.js), na stejném počítači i BroadcastChannel.
//
// Uzly jsou veřejné, proto:
//  - vše od správce je podepsané; kód místnosti je otisk jeho klíče, takže se za něj nikdo nevydává
//  - vše od hráčů a moderátora i osobní odpovědi jsou šifrované mezi oběma stranami (ECDH + AES-GCM)
//  - společný stav je zašifrovaný klíčem odvozeným z kódu místnosti
import { UZLY, POVOLENE_KODY } from '../config.js?v=2.1.1';

const S = crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SG = { name: 'ECDSA', namedCurve: 'P-256' }, SH = { name: 'ECDSA', hash: 'SHA-256' };
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const z64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hash = async (d) => new Uint8Array(await S.digest('SHA-256', typeof d === 'string' ? enc.encode(d) : d));
const spoj = (a, b) => { const r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };

const ABECEDA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const cistyKod = (s) => String(s || '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-HJKMNP-TV-Z]/g, '').slice(0, 8);
export const peknyKod = (k) => `${k.slice(0, 4)}-${k.slice(4)}`;
export const povoleny = (kod) => !POVOLENE_KODY.length || POVOLENE_KODY.some((k) => cistyKod(k) === kod);
export const kodSpravce = (klice) => kodZKlicu(z64(klice.sp), z64(klice.ep));
async function kodZKlicu(sp, ep) {
  const h = await hash(spoj(sp, ep)); let n = 0n, s = '';
  for (let i = 0; i < 5; i++) n = (n << 8n) | BigInt(h[i]);
  for (let i = 0; i < 8; i++) { s = ABECEDA[Number(n & 31n)] + s; n >>= 5n; }
  return s;
}

const aes = (raw) => S.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function zasifruj(k, text) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(spoj(iv, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(text))))); }
async function rozsifruj(k, s) { const u = z64(s); return dec.decode(await S.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, k, u.subarray(12))); }
const sdileny = async (priv, pub) => S.deriveKey({ name: 'ECDH', public: await S.importKey('raw', pub, EC, false, []) }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

export async function noveKlice() {
  const a = await S.generateKey(SG, true, ['sign', 'verify']), b = await S.generateKey(EC, true, ['deriveKey']);
  return { sp: b64(await S.exportKey('raw', a.publicKey)), ep: b64(await S.exportKey('raw', b.publicKey)), s: await S.exportKey('jwk', a.privateKey), e: await S.exportKey('jwk', b.privateKey), token: b64(crypto.getRandomValues(new Uint8Array(12))).replace(/[+/=]/g, 'x') };
}

// ---------- rozvod zpráv přes všechny uzly naráz ----------
class Rozvod {
  constructor(odber, prijem, zmena) {
    this.odber = odber; this.prijem = prijem; this.zmena = zmena; this.uzly = [];
    this.bc = new BroadcastChannel('hkviz1'); // projekce na stejném počítači jedou i bez internetu
    this.bc.onmessage = (e) => { if (this.odber.includes(e.data[0])) prijem(e.data[0], e.data[1]); };
    // Vlastní uzel jde podstrčit adresou jen při vývoji na localhostu.
    const test = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('uzel');
    for (const u of test ? test.split(',') : UZLY) {
      const adr = typeof u === 'string' ? { url: u } : u;
      const c = mqtt.connect(adr.url, { username: adr.jmeno, password: adr.heslo, reconnectPeriod: 3000, connectTimeout: 8000, keepalive: 25, clean: true, queueQoSZero: false, resubscribe: false });
      const z = { url: adr.url, ok: false, c }; this.uzly.push(z);
      c.on('connect', () => c.subscribe(this.odber, { qos: 0 }, (err) => { z.ok = !err; zmena(true); }));
      c.on('close', () => { if (z.ok) { z.ok = false; zmena(false); } });
      c.on('error', () => {});
      c.on('message', (t, m) => prijem(t, dec.decode(m)));
    }
  }
  posli(t, m) { this.bc.postMessage([t, m]); for (const u of this.uzly) if (u.ok) u.c.publish(t, m, { qos: 0 }); }
  get pocet() { return this.uzly.filter((u) => u.ok).length; }
}
const tema = async (kod) => 'hkviz1/' + b64(await hash('tema:' + kod)).slice(0, 16).replace(/[+/=]/g, '_');
const cidZ = async (pub) => b64(await hash(pub)).slice(0, 12).replace(/[+/=]/g, '_');
const fronta = () => { let p = Promise.resolve(); return (f) => (p = p.then(f).catch((e) => console.debug('zpráva zahozena', e?.message || e))); };

// ---------- strana správce ----------
export async function hostitel(klice, { prijem, zmena }) {
  const sp = z64(klice.sp), ep = z64(klice.ep), kod = await kodZKlicu(sp, ep), T = await tema(kod);
  const podpis = await S.importKey('jwk', klice.s, SG, false, ['sign']), priv = await S.importKey('jwk', klice.e, EC, false, ['deriveKey']);
  const km = await aes(await hash('klic:' + kod));
  const klienti = new Map(); let n = Date.now();
  const cislo = () => (n = Math.max(n + 1, Date.now()));
  const vRade = fronta(), ven = fronta();
  const R = new Rozvod([T + '/p'], (_, m) => vRade(async () => {
    if (m === '?') return prijem(null, { t: 'stav?' });
    const [pub64, telo] = JSON.parse(m), pub = z64(pub64), cid = await cidZ(pub);
    let k = klienti.get(cid);
    if (!k) { if (klienti.size > 500) klienti.clear(); klienti.set(cid, (k = { klic: await sdileny(priv, pub), n: 0 })); }
    const z = JSON.parse(await rozsifruj(k.klic, telo));
    if (!(z.n > k.n)) return; // kopie z druhého uzlu nebo přehraná zpráva
    k.n = z.n; prijem(cid, z);
  }), zmena);
  return {
    kod, rozvod: R,
    vsem: (z) => ven(async () => {
      const cis = cislo(), p = JSON.stringify({ ...z, n: cis });
      R.posli(T + '/h', await zasifruj(km, JSON.stringify([klice.sp, klice.ep, p, b64(await S.sign(SH, podpis, enc.encode(p)))])));
      return cis;
    }),
    jednomu: (cid, z) => ven(async () => { const k = klienti.get(cid); if (k) R.posli(`${T}/c/${cid}`, await zasifruj(k.klic, JSON.stringify({ ...z, n: cislo() }))); }),
  };
}

// ---------- hráč, moderátor, projekce ----------
async function mojeKlice(role) {
  // V demu běží víc hráčů v jednom okně, každý rám má proto vlastní totožnost.
  const ja = new URLSearchParams(location.search).get('ja'), sklad = role === 'platno' || ja ? sessionStorage : localStorage;
  const u = 'kviz.klic.' + role + (ja ? '.' + ja.slice(0, 10) : ''); let j = null;
  try { j = JSON.parse(sklad.getItem(u)); } catch {}
  if (!j) {
    const k = await S.generateKey(EC, true, ['deriveKey']);
    j = { p: b64(await S.exportKey('raw', k.publicKey)), k: await S.exportKey('jwk', k.privateKey) };
    try { sklad.setItem(u, JSON.stringify(j)); } catch {}
  }
  return { pub: j.p, priv: await S.importKey('jwk', j.k, EC, false, ['deriveKey']) };
}

/** ahoj() vrací obsah pozdravu; posílá se po připojení, po probuzení telefonu a pravidelně. */
export async function klient(kod, role, { ahoj, prijem, zmena, takt = 15000 }) {
  const T = await tema(kod), km = await aes(await hash('klic:' + kod)), ja = await mojeKlice(role), cid = await cidZ(z64(ja.pub));
  let overeno = null, sdil = null, n = Date.now(), nStav = 0, nJa = 0, videl = 0, cekaPozdrav = true;
  const obr = new Set(); const dovnitr = fronta(), ven = fronta();
  const stav = () => zmena({ uzly: R.pocet, hostitel: Date.now() - videl < 13000 });
  const posli = (z) => ven(async () => { if (sdil) R.posli(T + '/p', JSON.stringify([ja.pub, await zasifruj(sdil, JSON.stringify({ ...z, n: (n = Math.max(n + 1, Date.now())) }))])); });
  const pozdrav = () => { if (sdil) { cekaPozdrav = false; posli({ t: 'ahoj', role, ...ahoj() }); } else cekaPozdrav = true; };
  const R = new Rozvod([T + '/h', `${T}/c/${cid}`], (t, m) => dovnitr(async () => {
    if (t.endsWith('/h')) {
      const [sp, ep, p, sig] = JSON.parse(await rozsifruj(km, m));
      if (!overeno) {
        if ((await kodZKlicu(z64(sp), z64(ep))) !== kod) return;
        overeno = { sp, k: await S.importKey('raw', z64(sp), SG, false, ['verify']) };
        sdil = await sdileny(ja.priv, z64(ep));
      }
      if (sp !== overeno.sp || !(await S.verify(SH, overeno.k, z64(sig), enc.encode(p)))) return;
      const z = JSON.parse(p);
      if (Date.now() - videl > 13000) { videl = Date.now(); stav(); }
      if (cekaPozdrav) pozdrav();
      if (z.t === 'obr') { if (!obr.has(z.n)) { obr.add(z.n); prijem(z); } return; }
      // Tep nese číslo posledního stavu: když nám nějaký utekl, řekneme si o něj.
      if (z.t === 'tep') { if (z.stav > nStav && z.n > nStav) setTimeout(() => { if (z.stav > nStav) posli({ t: 'stav?' }); }, Math.random() * 800); videl = Date.now(); return; }
      videl = Date.now();
      if (z.n > nStav) { nStav = z.n; prijem(z); }
    } else if (sdil) {
      const z = JSON.parse(await rozsifruj(sdil, m));
      if (z.n > nJa) { nJa = z.n; prijem(z); }
    }
  }), (pripojeno) => {
    // Nováček ještě nezná klíč správce, jen si řekne o aktuální stav.
    if (pripojeno) { pozdrav(); if (!overeno) R.posli(T + '/p', '?'); }
    stav();
  });
  setInterval(stav, 3000);
  setInterval(pozdrav, takt);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { for (const u of R.uzly) if (!u.ok) u.c.reconnect(); pozdrav(); } });
  return { posli, pozdrav, cid };
}
