// Uzly, přes které si telefony, moderátor a projekce vyměňují zprávy. Používají se všechny
// naráz, takže výpadek jednoho hru nezastaví. Jsou veřejné a zdarma, bez záruky provozu.
// Vlastní uzel: { url: 'wss://…:8884/mqtt', jmeno: '…', heslo: '…' } (heslo pak uvidí každý návštěvník webu).
export const UZLY = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
