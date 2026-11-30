// KOZ Dövüş - iki telefon bağlantısı (WebRTC, PeerJS). Kilitli adım (lockstep): her iki taraf da aynı girdilerle
// aynı simülasyonu çalıştırır; sadece tuş girdileri gönderilir. GECIKME kadar kare girdi gecikmesi takılmayı önler.
export const GECIKME = 4;
const ONEK = "koz-dovus-";

export class Ag {
  constructor() {
    this.peer = null; this.conn = null; this.ben = 0;
    this.uzak = new Map();            // kare -> uzak girdi
    this.olay = {};                   // "bagli", "mesaj", "koptu", "hata"
  }
  on(ad, fn) { this.olay[ad] = fn; }
  _tetik(ad, x) { this.olay[ad] && this.olay[ad](x); }

  _baglantiKur(conn) {
    this.conn = conn;
    conn.on("open", () => this._tetik("bagli"));
    conn.on("data", (m) => {
      if (m.t === "g") { for (const [k, b] of m.l) this.uzak.set(k, b); }
      else this._tetik("mesaj", m);
    });
    conn.on("close", () => this._tetik("koptu"));
    conn.on("error", (e) => this._tetik("hata", e));
  }

  odaKur() {
    const kod = String(Math.floor(1000 + Math.random() * 9000));
    this.ben = 0;
    this.peer = new window.Peer(ONEK + kod);
    this.peer.on("connection", (c) => { if (!this.conn) this._baglantiKur(c); });
    this.peer.on("error", (e) => this._tetik("hata", e));
    return kod;
  }

  odayaKatil(kod) {
    this.ben = 1;
    this.peer = new window.Peer();
    this.peer.on("open", () => this._baglantiKur(this.peer.connect(ONEK + kod, { reliable: true })));
    this.peer.on("error", (e) => this._tetik("hata", e));
  }

  gonder(m) { if (this.conn && this.conn.open) this.conn.send(m); }

  // son birkaç kareyi tekrar gönder (paket kaybına karşı)
  girdiGonder(gecmis) { this.gonder({ t: "g", l: gecmis }); }

  sifirla() { this.uzak.clear(); }

  kapat() { try { this.conn && this.conn.close(); this.peer && this.peer.destroy(); } catch (e) {} this.conn = null; }
}
