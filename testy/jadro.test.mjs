import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as J from '../js/jadro.js';
import { importuj, zkontroluj } from '../js/sady.js';

const ab = (sp) => ({ typ: 'abcd', text: 'x', moznosti: ['a', 'b'], spravne: sp });
const sada = () => zkontroluj({ nazev: 'T', okruhy: [
  { nazev: 'A', otazky: [ab(0), { typ: 'text', text: 'y', spravne: ['České Budějovice'] }] },
  { nazev: 'B', otazky: [{ typ: 'odhad', text: 'z', spravne: 100 }] }], rozstrel: { text: 'r', spravne: 10 } });
const hra = (nast) => { const G = J.novaHra(sada(), nast); const a = J.prihlas(G, 'c1', 'Alfa').id, b = J.prihlas(G, 'c2', 'Beta').id; return { G, a, b }; };
const dal = (G, ted = 0) => assert.ok(J.povel(G, { co: 'dalsi', poz: J.pozice(G) }, ted), G.faze);

test('celá hra: žolík, uznání odpovědi, remíza a rozstřel', () => {
  const { G, a, b } = hra();
  dal(G); assert.equal(G.faze, 'okruh');
  assert.ok(J.vsadZolika(G, a)); assert.ok(!J.vsadZolika(G, a));
  dal(G); J.odpovez(G, a, '0.0', 0, 5); J.odpovez(G, b, '0.0', 1, 6);
  dal(G); dal(G); assert.deepEqual(J.body(G), { [a]: 2, [b]: 0 });
  dal(G); J.odpovez(G, a, '0.1', 'Praha', 1); J.odpovez(G, b, '0.1', 'ceske  budejovice!', 1);
  dal(G); dal(G); assert.equal(J.body(G)[b], 1);
  J.povel(G, { co: 'uznat', klic: '0.1', text: 'Praha', ano: true }); assert.equal(J.body(G)[a], 4);
  J.povel(G, { co: 'uznat', klic: '0.1', text: 'Praha', ano: false }); assert.equal(J.body(G)[a], 2);
  dal(G); assert.equal(G.faze, 'tabulka'); dal(G); dal(G);
  J.odpovez(G, a, '1.0', '50', 1); J.odpovez(G, b, '1.0', '99', 1);
  dal(G); dal(G); dal(G); assert.equal(G.faze, 'scitani');
  assert.equal(J.verejny(G, 0).tymy[0].b, null);
  dal(G); assert.deepEqual(new Set(G.rozstrel), new Set([a, b]));
  J.odpovez(G, a, 'R', 9, 1); J.odpovez(G, b, 'R', 15, 1);
  dal(G); dal(G); dal(G); assert.equal(G.faze, 'finale');
  assert.deepEqual(J.poradi(G).map((t) => [t.id, t.misto]), [[a, 1], [b, 2]]);
});

test('správná odpověď neunikne před odhalením', () => {
  const { G } = hra(); dal(G); dal(G);
  for (const f of ['otazka', 'stop']) { assert.equal(G.faze, f); const S = J.verejny(G, 0); assert.ok(!('spravne' in S) && !('pocty' in S) && !('ok' in S)); dal(G); }
  assert.equal(J.verejny(G, 0).spravne, 0);
});

test('po čase se odpovědi neberou, přidání času je znovu otevře', () => {
  const { G, a } = hra({ limit: 10 }); dal(G); dal(G, 1000);
  assert.ok(!J.odpovez(G, a, '0.0', 0, 99999)); assert.ok(J.tik(G, 99999)); assert.equal(G.faze, 'stop');
  assert.ok(!J.odpovez(G, a, '0.0', 0, 2000));
  J.povel(G, { co: 'cas' }, 100000); assert.ok(J.odpovez(G, a, '0.0', 0, 100001));
});

test('dvojklik neposune hru dvakrát a krok zpět vrátí body', () => {
  const { G, a } = hra(); const poz = J.pozice(G);
  J.povel(G, { co: 'dalsi', poz }, 0); assert.ok(!J.povel(G, { co: 'dalsi', poz }, 0));
  dal(G); J.odpovez(G, a, '0.0', 0, 1); dal(G); dal(G); assert.equal(J.body(G)[a], 1);
  J.povel(G, { co: 'zpet', poz: J.pozice(G) }, 0); assert.equal(G.faze, 'stop'); assert.equal(J.body(G)[a], 0);
});

test('odhalení až po okruhu', () => {
  const { G } = hra({ odhal: 'okruh' }); const f = [];
  while (J.popisDalsi(G)) { dal(G); f.push(G.faze + (G.rozstrel ? 'R' : '')); if (f.length > 40) break; }
  assert.deepEqual(f, ['okruh', 'otazka', 'stop', 'otazka', 'stop', 'kontrola', 'kontrola', 'tabulka', 'okruh', 'otazka', 'stop', 'kontrola', 'scitani', 'otazkaR', 'stopR', 'odhaleniR', 'finale']);
});

test('obsazené jméno chce PIN', () => {
  const { G, a } = hra();
  assert.equal(J.prihlas(G, 'c9', 'álfa').chyba, 'obsazeno'); assert.equal(J.prihlas(G, 'c9', 'Alfa', '0').chyba, 'pin');
  assert.equal(J.prihlas(G, 'c9', 'Alfa', G.tymy[a].pin).id, a); assert.equal(J.prihlas(G, 'c1').id, a);
});

test('bonus za rychlost dostane první správný', () => {
  const { G, a, b } = hra({ rychlost: true }); dal(G); dal(G);
  J.odpovez(G, b, '0.0', 0, 3); J.odpovez(G, a, '0.0', 0, 7); dal(G); dal(G);
  assert.deepEqual(J.body(G), { [a]: 1, [b]: 2 });
});

test('import: ukázka, původní formát, tabulka, chyby', () => {
  importuj(readFileSync(new URL('../sady/ukazka.json', import.meta.url), 'utf8'));
  const s = importuj('\n\n{"quizName":"Q","categories":[{"name":"N","questions":[{"id":"q1","text":"t","options":["a","b"],"correctAnswer":"B"}]}]}');
  assert.equal(s.okruhy[0].otazky[0].spravne, 1);
  const o = importuj('Pivo\tKdo?\tJá\tTy\tOn\nPivo\tKolik?\t42\nVíno\tCo?\tRýv/Ryzlink').okruhy;
  assert.equal(o[0].otazky[0].moznosti[o[0].otazky[0].spravne], 'Já'); assert.equal(o[0].otazky[1].typ, 'odhad'); assert.equal(o[1].otazky[0].spravne.length, 2);
  assert.throws(() => importuj('{"okruhy":[{"nazev":"N","otazky":[{"text":"t","moznosti":["a","b"]}]}]}'), /N, otázka 1/);
});

test('Jarda, rozhodni se!: každý tým má svůj život dopočítaný z rozhodnutí', () => {
  const s = importuj(readFileSync(new URL('../sady/jarda.json', import.meta.url), 'utf8')), vse = s.okruhy.flatMap((o) => o.otazky);
  assert.equal(vse.length, 29); assert.equal(s.konce.length, 4);
  for (const o of vse) { assert.ok(o.vypravej && o.kdy && o.fakt && o.titulek && o.bez !== undefined && o.udalost.cislo && o.udalost.lekce && o.udalost.zdroj); assert.equal(o.moznosti.length, o.nasledky.length); }
  const G = J.novaHra(s), [a, b, c] = ['Alfa', 'Beta', 'Gama'].map((n, i) => J.prihlas(G, 'c' + i, n).id);
  // Čísla musí sedět s nezávislým výpočtem v generátoru sady (jarda.py).
  const volby = { [a]: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [b]: [0, 1, 2, 0, 0, 1, 0, 3, 2, 1, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 2, 3, 0, 1, 2, 0, 1] };
  let n = 0, d = 0; dal(G); assert.equal(J.verejny(G, 0).zolik, false); assert.ok(!J.vsadZolika(G, a));
  while (G.faze !== 'finale') {
    const S = J.verejny(G, 0);
    if (G.faze === 'vypraveni') { assert.ok(S.uvod.titulek && !S.ot && !JSON.stringify(S).includes(J.otazka(G).vypravej)); assert.ok(J.moderatorsky(G, 0).vypravej); assert.ok(!J.odpovez(G, a, J.klic(G), 0, 1)); }
    if (G.faze === 'otazka') { assert.ok(!S.nasledky); for (const t of [a, b]) assert.ok(J.odpovez(G, t, J.klic(G), volby[t][n], 1)); n++; }
    if (G.faze === 'dejiny') { d++; assert.equal(S.dejiny.nazev, J.otazka(G).udalost.nazev); assert.ok(!S.dejiny.zdroj); }
    if (G.faze === 'odhaleni') assert.equal(S.nasledky.length, S.ot.moznosti.length);
    dal(G);
  }
  assert.equal(d, 29);
  const Z = J.zivoty(G), S = J.verejny(G, 0), B = J.body(G);
  const soucet = (z) => Math.round(z.uspory + z.akcie + z.byt);
  assert.deepEqual([Z[a].radost, Z[b].radost], [106, 43]);
  assert.ok(Math.abs(soucet(Z[a]) - 123576) < 5 && Math.abs(soucet(Z[b]) - -443141) < 5);
  assert.equal(B[b], Z[b].radost + Z[b].penize); assert.ok(Number.isInteger(B[c]));
  for (const t of S.tymy) assert.equal(t.k, s.konce.findIndex((x) => t.zv.r >= (x.radost ?? -1e9) && t.zv.p >= (x.penize ?? -1e9)));
  G.odpovedi['0.0'][a].v = 0; assert.ok(J.zivoty(G)[a].radost > Z[a].radost); // oprava se promítne do celého života
});
