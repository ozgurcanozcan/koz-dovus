// KOZ Dövüş - deterministik dövüş mantığı (60 tık/sn). Sadece tamsayı aritmetiği: iki telefonda aynı sonucu verir.
import { KARAKTER } from "./karakterler.js";

export const TUS = { SOL: 1, SAG: 2, YUKARI: 4, ASAGI: 8, YUMRUK: 16, TEKME: 32, BLOK: 64, OZEL: 128 };
export const SAHNE_GEN = 1000;          // sahne genişliği (birim)
const YER = 0, YERCEKIMI = 1, ZIPLA = 13, MIN_ARA = 70;
export const RAUND_SURE = 60 * 60;      // 60 sn
export const MAKS_CAN = 1000;

// Saldırılar: h hazırlık, e etkin, t toparlanma, hasar, menzil, sers (sersemletme), it (itme), ust (y aralığı),
// alt: true -> ayakta blokla durmaz (çömelerek bloklanır), yuksek: true -> çömelene değmez,
// yere: yere serer, havaya: havaya kaldırır (kombo bitişi), donma: vuruş anında oyunun duraklayacağı kare
const VURUS = {
  yumruk:  { h: 4, e: 3, t: 9,  hasar: 45, menzil: 95,  sers: 17, it: 5,  yuksek: true, donma: 3 },
  yumruk2: { h: 4, e: 3, t: 11, hasar: 55, menzil: 100, sers: 19, it: 7,  yuksek: true, donma: 4 },
  tekme:   { h: 7, e: 4, t: 15, hasar: 75, menzil: 125, sers: 20, it: 10, donma: 5 },
  bitis:   { h: 8, e: 5, t: 20, hasar: 110, menzil: 130, sers: 30, it: 16, havaya: true, donma: 8 },
  altTekme:{ h: 7, e: 4, t: 18, hasar: 60, menzil: 135, sers: 24, it: 6,  alt: true, yere: true, donma: 5 },
  altYumruk:{ h: 4, e: 3, t: 9, hasar: 35, menzil: 90,  sers: 15, it: 4,  alt: true, donma: 3 },
  havaTekme:{ h: 4, e: 8, t: 6, hasar: 70, menzil: 115, sers: 20, it: 9,  hava: true, donma: 5 },
};
// kombo zinciri: [şu anki saldırı][basılan tuş] -> sonraki saldırı (vuruş değdiyse, toparlanma başında)
const ZINCIR = {
  yumruk: { YUMRUK: "yumruk2", TEKME: "tekme" },
  yumruk2: { TEKME: "bitis", YUMRUK: "tekme" },
  altYumruk: { YUMRUK: "altYumruk", TEKME: "altTekme" },
};
const SALDIRI = new Set(Object.keys(VURUS));
const FIRLAT = { h: 5, menzil: 85, hasar: 95, sure: 40 };
export { VURUS, FIRLAT };

function istatistik(kim) {
  const s = KARAKTER[kim].stat || {};
  return { hiz: s.hiz || 5, guc: s.guc || 100, can: s.can || MAKS_CAN, agirlik: s.agirlik || 100 };
}

function yeniDovuscu(kim, x, yon) {
  const st = istatistik(kim);
  return { kim, x, y: YER, vx: 0, vy: 0, yon, can: st.can, maksCan: st.can, enerji: 0, durum: "dur", kare: 0,
           vurdu: false, yavas: 0, raundGalibiyet: 0, sers: 0, kombo: 0, dokunulmaz: 0, zincir: null };
}

export function yeniOyun(k1, k2) {
  return { tik: 0, sure: RAUND_SURE, raund: 1, bitis: 0, kazanan: -1, olaylar: [], mermi: [], donma: 0,
           d: [yeniDovuscu(k1, 350, 1), yeniDovuscu(k2, 650, -1)], mac: -1 };
}

function raundSifirla(o) {
  for (const [i, x] of [[0, 350], [1, 650]]) {
    const f = o.d[i], g = f.raundGalibiyet, kim = f.kim;
    o.d[i] = yeniDovuscu(kim, x, i === 0 ? 1 : -1);
    o.d[i].raundGalibiyet = g;
  }
  o.mermi = []; o.sure = RAUND_SURE; o.bitis = 0; o.kazanan = -1; o.raund++; o.donma = 0;
  o.olaylar.push({ tur: "raundBasla", raund: o.raund });
}

function durumaGec(f, durum) { f.durum = durum; f.kare = 0; f.vurdu = false; f.zincir = null; }

function bloklu(hedef, saldiran, alt) {
  if (hedef.yon !== -saldiran.yon || hedef.y > YER) return false;
  if (hedef.durum === "blok") return !alt;                // ayakta blok alt saldırıyı tutmaz
  if (hedef.durum === "altBlok") return true;             // çömelerek blok her yer saldırısını tutar
  return false;
}

function hasarVer(o, saldiran, hedef, v, mermi) {
  const stS = istatistik(saldiran.kim), stH = istatistik(hedef.kim);
  const hasar = Math.floor(v.hasar * stS.guc / 100);
  const it = Math.floor(v.it * 100 / stH.agirlik);
  if (bloklu(hedef, saldiran, v.alt)) {
    hedef.can -= Math.floor(hasar / 8);
    hedef.x += saldiran.yon * Math.floor(it / 2);
    hedef.kare = 0; hedef.sers = 10;
    o.donma = 2;
    o.olaylar.push({ tur: "blok", x: hedef.x, y: hedef.y + 110, i: o.d.indexOf(hedef) });
  } else {
    // kombo ölçeklemesi: art arda vuruşta hasar azalır
    const olcek = Math.max(40, 100 - hedef.kombo * 12);
    const h = Math.floor(hasar * olcek / 100);
    hedef.can -= h;
    hedef.kombo++;
    hedef.x += saldiran.yon * it;
    if (v.havaya || (hedef.y > YER && !v.yere)) {
      durumaGec(hedef, "havada"); hedef.vy = v.havaya ? 15 : 8; hedef.vx = saldiran.yon * 4;
    } else if (v.yere) {
      durumaGec(hedef, "yere");
    } else {
      durumaGec(hedef, "darbe");
    }
    hedef.sers = v.sers;
    o.donma = v.donma || 4;
    o.olaylar.push({ tur: "vurus", x: hedef.x, y: hedef.y + 115, guc: h, i: o.d.indexOf(hedef),
                     agir: (v.donma || 0) >= 6, kombo: hedef.kombo, mermi: !!mermi });
  }
  saldiran.enerji = Math.min(100, saldiran.enerji + 9);
  hedef.enerji = Math.min(100, hedef.enerji + 6);
  if (hedef.can <= 0) olumcul(o, saldiran, hedef);
}

// can bitti: maçı belirleyen raundsa kaybeden sersem ayakta kalır (bitiriş fırsatı), değilse yere düşer
export const BITIR = { pencere: 300, menzil: 230, sahne: 270 };
function olumcul(o, saldiran, hedef) {
  hedef.can = 0;
  if (saldiran.raundGalibiyet >= 1 && !o.bitirme && !o.bitis) {
    durumaGec(hedef, "sersem"); hedef.vx = 0; hedef.vy = Math.max(hedef.vy, 0);
    o.bitirme = 1; o.donma = 18;
    o.kazanan = o.d.indexOf(saldiran);
    o.olaylar.push({ tur: "bitirFirsat", i: o.kazanan, kurban: o.d.indexOf(hedef) });
  } else if (!o.bitirme) {
    durumaGec(hedef, "nakavt"); o.donma = 14;
    if (hedef.y === YER) hedef.vy = 9;
  }
}

function ozelBasla(o, i) {
  const f = o.d[i];
  f.enerji -= 50;
  durumaGec(f, "ozel");
  o.olaylar.push({ tur: "ozel", kim: f.kim, i });
}

function ozelIlerle(o, i) {
  const f = o.d[i], r = o.d[1 - i], ozel = KARAKTER[f.kim].ozel;
  if (ozel.tur === "mermi" && f.kare === ozel.cikis) {
    o.mermi.push({ sahip: i, x: f.x + f.yon * 60, y: 130, vx: f.yon * ozel.hiz, omur: 90, tur: f.kim,
                   hasar: ozel.hasar, yavaslat: ozel.yavaslat || 0, sersem: ozel.sersem || 18 });
  }
  if (ozel.tur === "dalga" && f.kare >= ozel.cikis && f.kare < ozel.cikis + 20 && !f.vurdu) {
    const yaricap = 60 + (f.kare - ozel.cikis) * 10;
    if (Math.abs(r.x - f.x) <= yaricap && r.y < 40 && r.durum !== "nakavt" && !r.dokunulmaz) {
      f.vurdu = true;
      hasarVer(o, f, r, { hasar: ozel.hasar, sers: 40, it: 14, yere: true, donma: 8, alt: true });
    }
  }
  if (ozel.tur === "tokat" && f.kare === ozel.cikis && !f.vurdu) {   // yakın mesafe, tek ve ağır tokat
    const ara = (r.x - f.x) * f.yon;
    if (ara > 0 && ara <= ozel.menzil && r.y < 60 && r.durum !== "nakavt" && !r.dokunulmaz) {
      f.vurdu = true;
      hasarVer(o, f, r, { hasar: ozel.hasar, sers: 50, it: 70, havaya: true, donma: 16 });
      o.olaylar.push({ tur: "tokat", i: o.d.indexOf(r), x: r.x, y: r.y + 140 });
    } else o.olaylar.push({ tur: "bos" });
  }
  if (f.kare >= ozel.sure) durumaGec(f, "dur");
}

function vurusDene(o, f, r, v) {
  if (f.vurdu || r.durum === "nakavt" || r.dokunulmaz || r.durum === "firlatildi") return;
  const ara = (r.x - f.x) * f.yon;
  const comelik = r.durum === "comel" || r.durum === "altBlok" || r.durum === "altYumruk" || r.durum === "altTekme";
  if (v.yuksek && comelik && r.y === YER) return;          // yüksek yumruk çömelenin üstünden geçer
  const dikey = v.hava ? Math.abs(r.y - f.y) < 140 : Math.abs(r.y - f.y) < 80;
  if (ara > 0 && ara <= v.menzil && dikey) {
    f.vurdu = true;
    hasarVer(o, f, r, v);
  }
}

function adim(o, i, girdi) {
  const f = o.d[i], r = o.d[1 - i], st = istatistik(f.kim);
  f.kare++;
  if (f.yavas > 0) f.yavas--;
  if (f.dokunulmaz > 0) f.dokunulmaz--;
  const hiz = f.yavas > 0 ? Math.max(1, Math.floor(st.hiz / 2)) : st.hiz;
  const yerde = f.y === YER && f.vy <= 0;
  if (!["darbe", "havada", "yere"].includes(f.durum)) f.kombo = 0;

  if (o.fatal) {                               // bitiriş sahnesi: iki taraf da sahnede kilitli
    // hareket yok; görsel taraf sahneyi oynatır
  } else if (o.bitirme) {                      // bitiriş fırsatı: kazanan serbest, kaybeden sersem
    if (i !== o.kazanan) { if (f.durum !== "sersem" && yerde) durumaGec(f, "sersem"); }
    else if (girdi & TUS.OZEL && yerde && Math.abs(r.x - f.x) <= BITIR.menzil && !SALDIRI.has(f.durum)) {
      o.fatal = { i, kare: 0 };
      f.yon = r.x >= f.x ? 1 : -1; r.yon = -f.yon;
      durumaGec(f, "fatal"); durumaGec(r, "fatalKurban");
      o.olaylar.push({ tur: "fatal", i, kim: f.kim, kurban: 1 - i, kurbanKim: r.kim });
    } else if (SALDIRI.has(f.durum)) {
      const v = VURUS[f.durum];
      if (f.kare >= v.h + v.e + v.t) durumaGec(f, "dur");
    } else if (yerde) {
      f.yon = r.x >= f.x ? 1 : -1;
      f.vx = (girdi & TUS.SAG ? st.hiz : 0) - (girdi & TUS.SOL ? st.hiz : 0);
      const yeni = f.vx === 0 ? "dur" : ((f.vx > 0) === (f.yon > 0) ? "ileri" : "geri");
      if (f.durum !== yeni) durumaGec(f, yeni);
    }
  } else if (o.bitis) {   // raund bitti: kazanan sevinir
    if (f.can > 0 && yerde && o.kazanan === i && f.durum !== "zafer") durumaGec(f, "zafer");
    else if (f.can > 0 && yerde && o.kazanan === 1 - i && f.durum !== "yenik") durumaGec(f, "yenik");   // süre bitti, kaybeden ayakta
  } else if (f.durum === "nakavt") {
    // yerde kal
  } else if (f.durum === "darbe") {
    if (f.kare >= f.sers) durumaGec(f, "dur");
  } else if (f.durum === "havada") {
    if (yerde && f.kare > 3) { durumaGec(f, "yere"); f.sers = 10; }
  } else if (f.durum === "yere") {
    if (f.kare >= f.sers + 32) { durumaGec(f, "dur"); f.dokunulmaz = 30; o.olaylar.push({ tur: "kalk", i }); }
  } else if (f.durum === "firlatildi") {
    if (yerde && f.kare > 8) { durumaGec(f, "yere"); f.sers = 14; }
  } else if (f.durum === "firlat") {
    if (f.kare === FIRLAT.h) {
      const ara = (r.x - f.x) * f.yon;
      if (ara > 0 && ara <= FIRLAT.menzil && r.y === YER && !r.dokunulmaz && !["nakavt", "yere", "havada"].includes(r.durum)) {
        const hasar = Math.floor(FIRLAT.hasar * st.guc / 100);
        r.can -= hasar; r.kombo = 1;
        durumaGec(r, "firlatildi"); r.vy = 12; r.vx = f.yon * 7; r.yon = -f.yon;
        o.donma = 6;
        o.olaylar.push({ tur: "vurus", x: r.x, y: 140, guc: hasar, i: 1 - i, agir: true, kombo: 1, firlat: true });
        if (r.can <= 0) olumcul(o, f, r);
      } else o.olaylar.push({ tur: "bos", i });
    }
    if (f.kare >= FIRLAT.sure) durumaGec(f, "dur");
  } else if (SALDIRI.has(f.durum)) {
    const v = VURUS[f.durum];
    if (f.kare > v.h && f.kare <= v.h + v.e) vurusDene(o, f, r, v);
    // kombo: vuruş değdiyse toparlanma sırasında sonraki tuş zinciri başlatır
    const z = ZINCIR[f.durum];
    if (z) {
      // tuş tamponu: saldırı boyunca basılan sonraki tuş hatırlanır, vuruş değdiyse toparlanmada zincir başlar
      if (f.kare >= 2) {
        if (girdi & TUS.YUMRUK && z.YUMRUK) f.zincir = z.YUMRUK;
        if (girdi & TUS.TEKME && z.TEKME) f.zincir = z.TEKME;
      }
      if (f.zincir && f.vurdu && f.kare >= v.h + v.e + 2) {
        const s = f.zincir; durumaGec(f, s); o.olaylar.push({ tur: "zincir", i, s }); return fizik(f);
      }
    }
    if (f.durum === "havaTekme" && yerde && f.kare > 2) durumaGec(f, "dur");
    else if (f.kare >= v.h + v.e + v.t) durumaGec(f, yerde && (girdi & TUS.ASAGI) ? "comel" : "dur");
  } else if (f.durum === "ozel") {
    ozelIlerle(o, i);
  } else if (f.durum === "zipla") {
    if (girdi & TUS.TEKME || girdi & TUS.YUMRUK) durumaGec(f, "havaTekme");
  } else {
    // serbest: yürü / zıpla / çömel / blok / saldır
    if (yerde) f.yon = r.x >= f.x ? 1 : -1;
    const asagi = girdi & TUS.ASAGI;
    const yumrukTekme = (girdi & TUS.YUMRUK) && (girdi & TUS.TEKME);
    if (girdi & TUS.OZEL && f.enerji >= 50 && yerde) ozelBasla(o, i);
    else if (yumrukTekme && yerde) durumaGec(f, "firlat");
    else if (girdi & TUS.YUMRUK) durumaGec(f, asagi ? "altYumruk" : "yumruk");
    else if (girdi & TUS.TEKME) durumaGec(f, asagi ? "altTekme" : "tekme");
    else if (girdi & TUS.BLOK && yerde) {
      const b = asagi ? "altBlok" : "blok";
      if (f.durum !== b) durumaGec(f, b);
      f.vx = 0;
    } else if (yerde) {
      if (asagi) { if (f.durum !== "comel") durumaGec(f, "comel"); f.vx = 0; }
      else {
        f.vx = (girdi & TUS.SAG ? hiz : 0) - (girdi & TUS.SOL ? hiz : 0);
        if (girdi & TUS.YUKARI) { f.vy = ZIPLA; f.vx = Math.sign(f.vx) * Math.max(3, hiz - 1); durumaGec(f, "zipla"); }
        else {
          const yeni = f.vx === 0 ? "dur" : ((f.vx > 0) === (f.yon > 0) ? "ileri" : "geri");
          if (f.durum !== yeni) durumaGec(f, yeni);
        }
      }
    }
  }
  fizik(f);
}

function fizik(f) {
  const sabit = ["ozel", "darbe", "blok", "altBlok", "comel", "nakavt", "zafer", "yenik", "yere", "firlat", "yumruk", "yumruk2",
                 "tekme", "bitis", "altTekme", "altYumruk"];
  const yerde = f.y === YER && f.vy <= 0;
  if (yerde && sabit.includes(f.durum)) f.vx = 0;
  if (yerde && f.durum === "darbe") f.vx = 0;
  f.x += f.vx;
  if (f.y > YER || f.vy > 0) {
    f.y += f.vy; f.vy -= YERCEKIMI;
    if (f.y <= YER) {
      f.y = YER; f.vy = 0;
      if (f.durum === "zipla") durumaGec(f, "dur");
      if (["havada", "firlatildi", "nakavt"].includes(f.durum)) f.vx = 0;
    }
  }
}

export function ilerle(o, g0, g1) {
  o.tik++;
  o.olaylar = [];
  if (o.mac >= 0) return o;            // maç bitti
  const SALD = TUS.YUMRUK | TUS.TEKME | TUS.OZEL;
  if (o.donma > 0) {                         // vuruş duraklaması (hit-stop): bu sırada basılan saldırı tuşları saklanır
    o.donma--;
    o.d[0].tampon = (o.d[0].tampon || 0) | (g0 & SALD);
    o.d[1].tampon = (o.d[1].tampon || 0) | (g1 & SALD);
    return o;
  }
  const t0 = o.d[0].tampon || 0, t1 = o.d[1].tampon || 0;
  o.d[0].tampon = 0; o.d[1].tampon = 0;
  adim(o, 0, g0 | t0);
  adim(o, 1, g1 | t1);
  // iç içe girmesinler
  const a = o.d[0], b = o.d[1];
  const ara = b.x - a.x;
  if (Math.abs(ara) < MIN_ARA && Math.abs(a.y - b.y) < 100) {
    const it = Math.ceil((MIN_ARA - Math.abs(ara)) / 2) * (ara >= 0 ? 1 : -1);
    a.x -= it; b.x += it;
  }
  for (const f of o.d) f.x = Math.max(40, Math.min(SAHNE_GEN - 40, f.x));
  // mermiler
  for (const m of o.mermi) {
    m.x += m.vx; m.omur--;
    const h = o.d[1 - m.sahip];
    if (m.omur > 0 && Math.abs(h.x - m.x) < 50 && h.y < 120 && h.durum !== "nakavt" && !h.dokunulmaz) {
      m.omur = 0;
      const blokta = bloklu(h, o.d[m.sahip], false);
      hasarVer(o, o.d[m.sahip], h, { hasar: m.hasar, sers: m.sersem, it: 8, donma: 5 }, true);
      if (m.yavaslat && !blokta) h.yavas = m.yavaslat;
    }
  }
  o.mermi = o.mermi.filter(m => m.omur > 0 && m.x > 0 && m.x < SAHNE_GEN);
  // bitiriş fırsatı ve sahnesi
  if (o.fatal) {
    o.fatal.kare++;
    if (o.fatal.kare >= BITIR.sahne) {
      o.d[o.fatal.i].raundGalibiyet++;
      o.mac = o.fatal.i;
      o.olaylar.push({ tur: "mac", kazanan: o.mac, fatal: true });
    }
    return o;
  }
  if (o.bitirme) {
    o.bitirme++;
    if (o.bitirme > BITIR.pencere) {           // süre doldu: kaybeden düşer, normal galibiyet
      const k = o.d[1 - o.kazanan];
      durumaGec(k, "nakavt"); k.vy = 6;
      o.bitirme = 0; o.bitis = 1; o.d[o.kazanan].raundGalibiyet++;
      o.olaylar.push({ tur: "raund", kazanan: o.kazanan, ko: true });
    }
    return o;
  }
  // süre ve raund
  if (!o.bitis) {
    o.sure--;
    if (a.can <= 0 || b.can <= 0 || o.sure <= 0) {
      o.bitis = 1;
      const oa = a.can * 1000 / a.maksCan, ob = b.can * 1000 / b.maksCan;
      o.kazanan = oa === ob ? -1 : (oa > ob ? 0 : 1);
      if (o.kazanan >= 0) o.d[o.kazanan].raundGalibiyet++;
      o.olaylar.push({ tur: "raund", kazanan: o.kazanan, ko: a.can <= 0 || b.can <= 0 });
    }
  } else {
    o.bitis++;
    if (o.bitis > 200) {
      if (a.raundGalibiyet >= 2 || b.raundGalibiyet >= 2) {
        o.mac = a.raundGalibiyet >= 2 ? 0 : 1;
        o.olaylar.push({ tur: "mac", kazanan: o.mac });
      } else raundSifirla(o);
    }
  }
  return o;
}

// bilgisayar rakip (sadece yerel modda; ağ oyununda kullanılmaz). zorluk: 1 kolay, 2 orta, 3 zor
// Bilgisayar rakip. Her karede değil, insan gibi aralıklarla karar verir; rakibin her hamlesine bir kez
// ve tepki gecikmesiyle karşılık verir. zorluk: 1 kolay, 2 normal, 3 zor.
const YZ = [null,
  { aralik: 28, gecikme: 18, blok: .10, kacis: .05, kombo: .15, saldiri: .30, ozel: .10, yaklas: .70, geri: .20 },
  { aralik: 18, gecikme: 11, blok: .30, kacis: .20, kombo: .45, saldiri: .45, ozel: .20, yaklas: .85, geri: .20 },
  { aralik: 10, gecikme: 6,  blok: .60, kacis: .40, kombo: .80, saldiri: .60, ozel: .35, yaklas: .95, geri: .15 },
];
export function yapayZeka(o, i, rastgele, zorluk = 2) {
  const f = o.d[i], r = o.d[1 - i], Z = YZ[zorluk] || YZ[2];
  const ara = Math.abs(r.x - f.x);
  const ileri = r.x > f.x ? TUS.SAG : TUS.SOL, geri = r.x > f.x ? TUS.SOL : TUS.SAG;
  const b = o.yz || (o.yz = { kalan: 0, tus: 0, ilk: false, rDurum: "", rKare: 0, tepki: -1, tepkiTus: 0, tepkiSure: 0, fDurum: "", kombo: null });
  if (o.bitirme) {                               // bitiriş fırsatı: yaklaş ve bitir
    if (o.kazanan !== i) return 0;
    if (ara > BITIR.menzil - 40) return ileri;
    return rastgele() < 0.04 ? TUS.OZEL : 0;
  }
  // rakibin yeni hamlesi: bir kez karar ver, tepki gecikmesinden sonra uygula
  const yeniHamle = r.durum !== b.rDurum || r.kare < b.rKare;
  b.rDurum = r.durum; b.rKare = r.kare;
  if (yeniHamle) {
    if (SALDIRI.has(r.durum) && ara < 170 && rastgele() < Z.blok) {
      b.tepki = Z.gecikme; b.tepkiTus = VURUS[r.durum].alt ? (TUS.BLOK | TUS.ASAGI) : TUS.BLOK; b.tepkiSure = 22;
    } else if (r.durum === "ozel" && rastgele() < Z.kacis) {
      b.tepki = Z.gecikme; b.tepkiTus = TUS.YUKARI | geri; b.tepkiSure = 4;
    }
  }
  if (b.tepki > 0) b.tepki--;
  else if (b.tepki === 0) {
    if (b.tepkiSure-- > 0 && (SALDIRI.has(r.durum) || r.durum === "ozel")) return b.tepkiTus;
    b.tepki = -1;
  }
  // kombo devamı: vuruş değince bir kez karar verir
  if (f.durum !== b.fDurum) { b.fDurum = f.durum; b.kombo = null; }
  if (SALDIRI.has(f.durum)) {
    if (f.vurdu && b.kombo === null) b.kombo = rastgele() < Z.kombo ? (rastgele() < 0.6 ? TUS.YUMRUK : TUS.TEKME) : 0;
    return b.kombo || 0;
  }
  // aralıklı karar: saldırı tuşu yalnız ilk karede basılır, hareket karar boyunca sürer
  if (b.kalan > 0) {
    b.kalan--;
    if (b.ilk) { b.ilk = false; return b.tus; }
    return b.tus & (TUS.SOL | TUS.SAG | TUS.ASAGI | TUS.BLOK);
  }
  b.kalan = Math.floor(Z.aralik * (0.6 + rastgele() * 0.8)); b.ilk = true;
  const yakinOzel = KARAKTER[f.kim].ozel.tur !== "tokat" || ara < KARAKTER[f.kim].ozel.menzil - 10;
  const z = rastgele();
  if (f.enerji >= 50 && yakinOzel && z < Z.ozel) b.tus = TUS.OZEL;
  else if (["darbe", "yere", "sersem"].includes(r.durum) && ara < 140) b.tus = z < Z.saldiri + .2 ? TUS.YUMRUK : 0;
  else if (ara > 120) b.tus = z < Z.yaklas ? ileri : (z < Z.yaklas + .05 ? (TUS.YUKARI | ileri) : 0);
  else if (z < Z.saldiri) {
    const k = rastgele();
    b.tus = k < .5 ? TUS.YUMRUK : k < .75 ? TUS.TEKME : k < .9 ? (TUS.ASAGI | TUS.TEKME) : (ara < 85 ? (TUS.YUMRUK | TUS.TEKME) : TUS.YUMRUK);
  }
  else if (z < Z.saldiri + Z.geri) b.tus = geri;
  else b.tus = rastgele() < .5 ? ileri : 0;
  b.ilk = false;
  return b.tus;
}
