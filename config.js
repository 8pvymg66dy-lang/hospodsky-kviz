// Uzly, přes které si telefony, moderátor a projekce vyměňují zprávy. Používají se všechny
// naráz, takže výpadek jednoho hru nezastaví. Jsou veřejné a zdarma, bez záruky provozu.
// Vlastní uzel: { url: 'wss://…:8884/mqtt', jmeno: '…', heslo: '…' } (heslo pak uvidí každý návštěvník webu).
export const UZLY = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

// Kódy kvízů, které na tomhle webu smějí běžet (kód najdeš ve správě vpravo nahoře, např. 'ABCD-1234').
// Prázdný seznam: správu si na webu může založit kdokoli, vždy ale jen svou vlastní.
// Vyplněný seznam: cizí správa se neotevře a cizí QR kódy tu nefungují.
export const POVOLENE_KODY = [];
