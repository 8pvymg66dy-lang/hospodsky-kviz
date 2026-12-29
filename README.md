# Hospodský kvíz

Kvíz do prohlížeče. Hráči odpovídají z mobilu, moderátor řídí hru z telefonu, otázky běží na jednom i více plátnech. Nepotřebuje vlastní server, stačí GitHub Pages.

| Stránka | Pro koho |
|---|---|
| `index.html` | hráči, vstup QR kódem nebo osmimístným kódem |
| `moderator.html` | moderátor na telefonu, vidí správné odpovědi |
| `platno.html` | projekce, otevřít lze kolikrát je potřeba |
| `admin.html` | správce: sady otázek, QR kódy, projekce, pravidla; za heslem |
| `demo.html` | ukázka na jedné stránce se cvičnými týmy, bez hesla |

## Spuštění na GitHubu
Settings → Pages → Source: *Deploy from a branch*, větev `main`, složka `/ (root)`. Web poběží na `https://<účet>.github.io/hospodsky-kviz/`.

## Jak to funguje
Hru řídí otevřený panel správce, musí tedy běžet po celou dobu kvízu. Zprávy mezi zařízeními roznášejí tři veřejné MQTT uzly naráz (`config.js`). Zprávy správce jsou podepsané, odpovědi hráčů a povely moderátora šifrované. Uzly jsou bez záruky provozu; pro větší akci si lze do `config.js` doplnit vlastní.

Sady otázek, klíče i rozehraná hra jsou uložené jen v prohlížeči správce. **Ostré sady s odpověďmi do tohoto veřejného repozitáře nenahrávej.** Zálohu stáhneš v Nastavení.

Sada může vyprávět příběh: okruh má `pribeh`, otázka `kdy` (rok a věk) a sada `konce` (závěr podle procenta získaných bodů). Otázka typu `volba` je rozhodnutí bez správné odpovědi: moderátor nejdřív čte `vypravej`, týmy pak vybírají z `moznosti` a každá má svůj následek v `nasledky` (text a účinek na úspory, akcie, byt a radost). Nepovinná `udalost` (název, velké číslo, vysvětlení, poučení, zdroj) se ukáže na vlastní obrazovce hned po výsledku. `mezitim` říká, co se s penězi stalo od minulého rozhodnutí, `bod` kolik peněz je jeden bod. Vzorem je `sady/jarda.json`. Jde o hru s dobovými čísly a zjednodušeným modelem, ne o investiční doporučení.

## Zabezpečení správy
- Správa se otevře až po zadání hesla. Heslem jsou zašifrované sady, klíče i rozehraná hra (PBKDF2 a AES-GCM). Heslo nejde obnovit.
- Hru umí řídit jen držitel klíče nebo odkazu pro moderátora. Kdo otevře `admin.html` jinde, k cizí hře se nedostane.
- Když do `POVOLENE_KODY` v `config.js` napíšeš svůj kód, na webu nepůjde založit ani spustit žádný jiný kvíz.

## Vývoj
`npm test` spustí testy pravidel. Před nahráním změn spusť `sh testy/verze.sh 2.3`, ať prohlížeče nemíchají staré soubory s novými. Místně: `npx http-server` a `http://localhost:8080/admin.html`; vlastní uzel jde na localhostu podstrčit přes `?uzel=ws://localhost:PORT`.

## Použité knihovny
[MQTT.js](https://github.com/mqttjs/MQTT.js) (MIT), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), písmo [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) (OFL 1.1).
