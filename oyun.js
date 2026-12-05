// KOZ Dövüş - görüntü, kontroller, menüler, ağ akışı.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { TUS, yeniOyun, ilerle, yapayZeka, MAKS_CAN, RAUND_SURE, VURUS, FIRLAT } from "./sim.js";
import { KARAKTER } from "./karakterler.js";
import { pozUygula, iskeletHazirla } from "./poz.js";
import { Ag, GECIKME } from "./ag.js";

const $ = (id) => document.getElementById(id);
const PARAM = new URLSearchParams(location.search);

// ------------------------------------------------------------------ sahne
const tuval = $("sahne");
const ciz = new THREE.WebGLRenderer({ canvas: tuval, antialias: true });
ciz.setPixelRatio(Math.min(devicePixelRatio, 2));
ciz.outputColorSpace = THREE.SRGBColorSpace;
const sahne = new THREE.Scene();
sahne.background = new THREE.Color(0x1a1218);
const kamera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
kamera.position.set(0, 1.6, 9);
sahne.add(new THREE.HemisphereLight(0xfff1dd, 0x3a2a30, 2.2));
const gunes = new THREE.DirectionalLight(0xffe2b8, 1.6); gunes.position.set(2, 6, 5); sahne.add(gunes);

// Lamb'in girişi (dış görsel): dikey görsel yanlara aynalanarak tekrarlanır, kaldırım hizası y=0
new THREE.TextureLoader().load("arka.jpg", (t) => {
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.MirroredRepeatWrapping; t.repeat.x = 3; t.offset.x = -1;
  const px = 0.00525, w = 1080 * px, h = 1920 * px;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 3, h), new THREE.MeshBasicMaterial({ map: t }));
  m.position.set(0, (1600 - 960) * px, -4.5); sahne.add(m);
});
sahne.background = new THREE.Color(0x2b2f4a);
const zemin = new THREE.Mesh(new THREE.PlaneGeometry(30, 10), new THREE.MeshStandardMaterial({ color: 0x5b6584, roughness: .95 }));
zemin.rotation.x = -Math.PI / 2; zemin.position.z = -1; sahne.add(zemin);

function boyutla() {
  // innerWidth iPhone'da yakınlaştırınca değişiyor; sayfa düzeninin gerçek boyutunu kullan
  const w = document.documentElement.clientWidth || innerWidth, h = document.documentElement.clientHeight || innerHeight;
  ciz.setSize(w, h, false); kamera.aspect = w / h; kamera.updateProjectionMatrix();
}
addEventListener("resize", boyutla); boyutla();

// iOS Safari user-scalable=no'yu yok sayıyor: hızlı dokunmalarda çift dokunma / kıstırma yakınlaştırması oyunu büyütüyordu
{
  const menuOgesi = (e) => e.target.closest && e.target.closest("input, button.b, .kart, a, #zorluk-sec button");
  const kaydirma = (e) => e.target.closest && e.target.closest("#e-sec");
  const engel = { passive: false };
  document.addEventListener("touchstart", (e) => { if (e.touches.length > 1 || !menuOgesi(e)) e.preventDefault(); }, engel);
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1 || !kaydirma(e)) e.preventDefault(); }, engel);
  document.addEventListener("touchend", (e) => { if (!menuOgesi(e)) e.preventDefault(); }, engel);
  for (const ad of ["gesturestart", "gesturechange", "gestureend", "dblclick"]) document.addEventListener(ad, (e) => e.preventDefault(), engel);
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const anaEkrandan = navigator.standalone || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  if (ios && !anaEkrandan) document.getElementById("ios-ipucu").style.display = "block";
}

// ------------------------------------------------------------------ karakter modelleri + hareket klipleri
const KAYNAK = {};
// durum -> [klip dosyası, döngü mü, kırpma başlangıcı sn, bitişi sn]. Vuruş anları ölçülerek kırpıldı:
// yumruk zirvesi ~0.55 sn (box_01), tekme ~0.65 sn, özel ~2.6 sn; böylece oyun mantığındaki etkin karelere denk gelir.
const KLIP_TABLO = {
  dur: ["idle", true], ileri: ["walk", true], geri: ["walk", true], zipla: ["jump", false, 0.3, 1.9],
  yumruk: ["box_01", false, 0.25, 1.1], yumruk2: ["box_01", false, 0.35, 1.15],
  tekme: ["front_kick_01", false, 0.35, 1.15], bitis: ["front_kick_01", false, 1.2, 2.1],
  altYumruk: ["box_01", false, 0.25, 1.0], altTekme: ["front_kick_01", false, 0.35, 1.15],
  havaTekme: ["front_kick_01", false, 0.35, 1.0], firlat: ["box_01", false, 0.25, 1.1],
  blok: ["box_01", "dondur", 0.1, 0.2], altBlok: ["box_01", "dondur", 0.1, 0.2], comel: ["fall", "dondur", 1.15, 1.25],
  darbe: ["hit_to_head", false, 0, 1.0], havada: ["hit_to_head", false, 0.1, 1.0],
  yere: ["fall", false, 0.9, 2.4], nakavt: ["fall", false, 0.9, 2.4], firlatildi: ["fall", false, 1.0, 2.4],
  ozel: ["ozel", false, 1.8, 3.8], zafer: ["victory_celebration", true],
  sersem: ["hit_to_head", "dondur", 0.45, 0.55], fatal: ["ozel", false, 1.4, 3.8], fatalKurban: ["hit_to_head", "dondur", 0.45, 0.55],
};
// karaktere özel klipler: genel tablonun üstüne yazılır (aynı biçim). Kırpma aralıkları klip ölçülerek ayarlandı.
const KLIP_KARAKTER = {
  ozgur:   { ozel: ["complain_01", false, 0.8, 1.9], zafer: ["fold_arms", true] },
  onat:    { ozel: ["pitch_baseball", false, 1.3, 2.3], zafer: ["cheer", true] },
  ozcan:   { zafer: ["bow", true] },
  koca:    { ozel: ["heart_pose", false, 0.7, 2.0], zafer: ["laugh_01", true], dur: ["standing_relax", true] },
  talat:   { ozel: ["make_a_call_02", false, 3.6, 5.4], zafer: ["wave_goodbye_02", true] },
  yagmur:  { ozel: ["angry_01", false, 1.9, 3.0], zafer: ["bow", true], dur: ["fold_arms", true] },
  cagatay: { ozel: ["shovel", false, 3.2, 4.3], zafer: ["dance_03", true] },
  ozan:    { ozel: ["slash", false, 1.4, 2.6], zafer: ["swagger", true] },
};
// herkes için ortak: raunt başı ısınma, süre bitince kaybedenin yenilgisi
Object.assign(KLIP_TABLO, { giris: ["warm_up", false, 0.2, 1.9], yenik: ["defeat_02", false, 1.2, 3.4] });
const KLIP_K = {};        // kim -> durum -> AnimationClip
// çömelerek yapılan hareketlerde gövde alçalır (klip ayakta kaydedildi)
const ALCAK = { altYumruk: 0.32, altTekme: 0.28, altBlok: 0.32 };
const KLIP = {};          // durum -> AnimationClip
function kirp(c, t0, t1, ad) {
  const yeni = c.clone(); yeni.name = ad;
  for (const t of yeni.tracks) {
    const n = t.getValueSize(), zaman = [], deger = [];
    for (let i = 0; i < t.times.length; i++) {
      if (t.times[i] < t0 - 1e-4 || t.times[i] > t1 + 1e-4) continue;
      zaman.push(t.times[i] - t0);
      for (let k = 0; k < n; k++) deger.push(t.values[i * n + k]);
    }
    if (!zaman.length) { zaman.push(0); for (let k = 0; k < n; k++) deger.push(t.values[k]); }
    t.times = new Float32Array(zaman); t.values = new Float32Array(deger);
  }
  yeni.duration = t1 - t0;
  return yeni;
}
async function modelleriYukle() {
  const yukle = new GLTFLoader();
  yukle.setMeshoptDecoder(MeshoptDecoder);     // Tripo GLB'leri meshopt sıkıştırmalı
  await Promise.all(Object.entries(KARAKTER).map(async ([id, k]) => {
    try { KAYNAK[id] = (await yukle.loadAsync(k.model)).scene; }
    catch (e) { console.warn("model yok, seçimde gösterilmeyecek:", id); }
  }));
  const adlar = [...new Set([...Object.values(KLIP_TABLO), ...Object.values(KLIP_KARAKTER).flatMap(Object.values)].map((v) => v[0]))];
  const ham = {};
  await Promise.all(adlar.map(async (ad) => {
    try {
      const g = await yukle.loadAsync("klipler/" + ad + ".glb");
      if (!g.animations.length) return;
      const c = g.animations[0];
      // yerinde oynat: kalçanın yatay kaymasını at (dövüşte konumu oyun mantığı belirler)
      c.tracks = c.tracks.filter((t) => !(t.name.endsWith(".position") && !/hips/i.test(t.name)));
      for (const t of c.tracks) {
        if (/hips/i.test(t.name) && t.name.endsWith(".position")) {
          const v = t.values, x0 = v[0], z0 = v[2];
          for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
        }
      }
      c.name = ad; ham[ad] = c;
    } catch (e) { /* klip yoksa koddan poz kullanılır */ }
  }));
  for (const [kim, tablo] of Object.entries(KLIP_KARAKTER)) {
    KLIP_K[kim] = {};
    for (const [durum, [ad, , t0, t1]] of Object.entries(tablo)) {
      if (!ham[ad]) continue;
      KLIP_K[kim][durum] = t0 !== undefined ? kirp(ham[ad], t0, Math.min(t1, ham[ad].duration), durum) : ham[ad];
    }
  }
  for (const [durum, [ad, , t0, t1]] of Object.entries(KLIP_TABLO)) {
    if (!ham[ad]) continue;
    KLIP[durum] = t0 !== undefined ? kirp(ham[ad], t0, Math.min(t1, ham[ad].duration), durum) : ham[ad];
    if (durum === "zipla") {   // yüksekliği oyun mantığı veriyor: klibin kendi kalça yüksekliğini sabitle
      KLIP[durum] = KLIP[durum].clone();
      for (const t of KLIP[durum].tracks) if (/hips/i.test(t.name) && t.name.endsWith(".position")) {
        const v = t.values, y0 = v[1]; for (let i = 1; i < v.length; i += 3) v[i] = y0;
      }
    }
  }
}

class Gorsel {
  constructor(id) {
    this.kok = new THREE.Group();
    const m = SkeletonUtils.clone(KAYNAK[id]);
    m.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      o.material = Array.isArray(o.material) ? o.material.map((x) => x.clone()) : o.material.clone();   // parlama karaktere özel
    });
    m.updateMatrixWorld(true);
    const kutu = new THREE.Box3().setFromObject(m, true);   // iskeletli gerçek boy
    const s = 1.8 / (kutu.max.y - kutu.min.y);
    m.scale.setScalar(s); m.position.y = -kutu.min.y * s;
    this.ic = new THREE.Group(); this.ic.add(m); this.kok.add(this.ic);
    this.isk = iskeletHazirla(m, KARAKTER[id].onDerece || 0);
    this.ic.rotation.y = this.isk.onAcisi; // modeli +x'e baktır
    sahne.add(this.kok);
    this.golge = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .35 }));
    this.golge.rotation.x = -Math.PI / 2; this.golge.position.y = 0.01; sahne.add(this.golge);
    this.parla = 0;
    this.klipli = Object.keys(KLIP).length > 0;
    if (this.klipli) {
      this.mixer = new THREE.AnimationMixer(m);
      this.eylem = {};
      // klipler Özgür'ün kalça yüksekliğiyle kaydedildi: kalça konumunu bu karakterin kendi boyuna ölçekle
      let kalca = null; m.traverse((o) => { if (o.isBone && /hips/i.test(o.name) && !kalca) kalca = o; });
      const ref = KLIP.dur && KLIP.dur.tracks.find((t) => /hips/i.test(t.name) && t.name.endsWith(".position"));
      this.tablo = Object.assign({}, KLIP_TABLO, KLIP_KARAKTER[id] || {});
      for (const [ad, c0] of Object.entries(Object.assign({}, KLIP, KLIP_K[id] || {}))) {
        let c = c0;
        if (kalca && ref) {
          const k = kalca.position.y / ref.values[1];
          c = c0.clone();
          for (const t of c.tracks) if (/hips/i.test(t.name) && t.name.endsWith(".position")) {
            const v = t.values;
            for (let i = 0; i < v.length; i += 3) { v[i] = kalca.position.x; v[i + 1] *= k; v[i + 2] = kalca.position.z; }
          }
        }
        this.eylem[ad] = this.mixer.clipAction(c);
      }
      this.simdiki = null; this.sonDurum = null;
      this.giris = 1.6;      // ilk raunt: maç açılırken ısınma (sonraki rauntlar raundBasla olayıyla)
    }
  }
  klipOynat(f) {
    // raunt başında (ilk ~1.3 sn, kımıldamadan) ısınma hareketi
    const durum = f.durum === "dur" && this.giris > 0 && this.eylem.giris ? "giris" : f.durum;
    let ad = this.eylem[durum] ? durum : "dur";
    const dongu = (this.tablo[ad] || [])[1];
    const a = this.eylem[ad];
    if (!a) return;
    if (durum !== this.sonDurum || (dongu === false && f.kare === 1 && a.time > 0.05 && durum !== "giris")) {
      a.reset();
      a.setLoop(dongu === true ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = dongu !== true;
      // saldırı klibini oyun mantığındaki süreye sığdır
      const v = VURUS[f.durum];
      const sure = v ? v.h + v.e + v.t : { darbe: 18, havada: 30, firlat: FIRLAT.sure, ozel: KARAKTER[f.kim].ozel.sure, fatal: 110 }[f.durum];
      a.timeScale = sure ? Math.max(.6, Math.min(3, a.getClip().duration / (sure / 60))) : 1;
      if (f.durum === "geri") a.timeScale = -1;
      if (dongu === "dondur") a.timeScale = 0;
      if (this.simdiki && this.simdiki !== a) a.crossFadeFrom(this.simdiki, .12, false);
      a.play(); this.simdiki = a; this.sonDurum = durum;
    }
  }
  guncelle(f, dt) {
    const x = (f.x - 500) / 100, y = f.y / 100;
    this.kok.position.set(x, y, 0);
    this.kok.rotation.y = f.yon > 0 ? 0 : Math.PI;
    this.golge.position.x = x; this.golge.scale.setScalar(Math.max(.5, 1 - y * .3));
    if (this.giris > 0) this.giris = f.durum === "dur" ? this.giris - dt : 0;
    if (this.klipli) { this.klipOynat(f); if (!oyun || !oyun.donma) this.mixer.update(dt); }
    else pozUygula(this.isk, f.durum, f.kare, dt, this.ic);
    // alçak hareketler + havaya savrulmada dönme
    const hedefY = -(ALCAK[f.durum] || 0);
    this.alcak = (this.alcak || 0) + (hedefY - (this.alcak || 0)) * Math.min(1, dt * 18);
    this.ic.position.y = this.alcak;
    const don = (f.durum === "havada" || f.durum === "firlatildi") ? -0.5 : 0;
    this.ic.rotation.z += (don - this.ic.rotation.z) * Math.min(1, dt * 10);
    // darbe anında kısa beyaz parlama
    if (this.parla > 0) { this.parla -= dt; this.parlat(Math.max(0, this.parla) * 4); }
    else if (this.parlak) this.parlat(0);
    // sersem: sallanma
    if (f.durum === "sersem") this.ic.rotation.z = Math.sin(performance.now() / 260) * .12;
    // bitiriş sahnesi ek dönüşümleri
    const e = this.ek;
    if (e) {
      this.kok.position.x += e.x || 0; this.kok.position.y += e.y || 0; this.kok.position.z += e.z || 0;
      this.kok.rotation.z = e.rz || 0;
      this.kok.rotation.y += e.ry || 0;
      const sx = e.sx ?? 1, sy = e.sy ?? sx; this.kok.scale.set(sx, sy, sx);
      this.kok.visible = !e.gizle; this.golge.visible = !e.gizle;
    }
  }
  xray(acik) {           // bitiriş: röntgen görüntüsü (camgöbeği tel kafes)
    this.ic.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
        m.wireframe = acik; if (m.emissive) m.emissive.setRGB(acik ? .25 : 0, acik ? .85 : 0, acik ? 1 : 0);
      }
    });
  }
  renkle(r, g, b) {      // bitiriş: modeli tek renge boya (taşlaşma, kömürleşme)
    this.ic.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
        m.map = null; m.color.setRGB(r, g, b); m.needsUpdate = true;   // doku kalkar, tek renk (taş/kömür)
      }
    });
  }
  parlat(g) {
    this.parlak = g > 0;
    this.ic.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) if (m.emissive) { m.emissive.setRGB(g, g, g); }
    });
  }
  kaldir() { sahne.remove(this.kok); sahne.remove(this.golge); }
}

// ------------------------------------------------------------------ efektler
const efektler = [];
function yaziDoku(metin, renk = "#fff", arka = "#000") {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = arka; g.beginPath(); g.roundRect(8, 8, 240, 96, 30); g.fill();
  g.beginPath(); g.moveTo(60, 100); g.lineTo(40, 124); g.lineTo(90, 100); g.fill();
  const boy = Math.min(52, Math.floor(400 / Math.max(1, metin.length)));   // uzun yazı balona sığsın
  g.fillStyle = renk; g.font = "bold " + boy + "px Bahnschrift, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(metin, 128, 58);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const DOKU = {};
function mermiDoku(kim) {
  if (!DOKU[kim]) {
    const y = KARAKTER[kim].ozel.yazi || "!";
    DOKU[kim] = yaziDoku(y, "#111", "#fff");
  }
  return DOKU[kim];
}
// vuruş kıvılcımı: parlak yıldız + dağılan parçacıklar
const yildizDoku = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(.25, "rgba(255,240,170,.95)"); r.addColorStop(1, "rgba(255,160,40,0)");
  g.fillStyle = r; g.beginPath();
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? 22 : 64; g.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); }
  g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function kivilcim(x, y, renk, buyuk) {
  const px = (x - 500) / 100, py = y / 100;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: yildizDoku, color: renk, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending }));
  const b = buyuk ? .9 : .55; s.scale.set(b, b, 1); s.position.set(px, py, .5); s.material.rotation = Math.random() * 3;
  sahne.add(s); efektler.push({ m: s, omur: .14, tur: "yildiz", b });
  const n = buyuk ? 14 : 7;
  for (let i = 0; i < n; i++) {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: yildizDoku, color: renk, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending }));
    const k = .08 + Math.random() * .08; p.scale.set(k, k, 1); p.position.set(px, py, .5);
    const a = Math.random() * Math.PI * 2, h = 2 + Math.random() * 3;
    sahne.add(p); efektler.push({ m: p, omur: .35 + Math.random() * .2, tur: "parca", vx: Math.cos(a) * h, vy: Math.sin(a) * h + 1.5 });
  }
}
function toz(x) {   // yere düşünce toz
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: yildizDoku, color: 0xc8c0b8, transparent: true, opacity: .5, depthWrite: false }));
    const k = .25 + Math.random() * .2; p.scale.set(k, k, 1); p.position.set((x - 500) / 100 + (Math.random() - .5) * .8, .1, .3);
    sahne.add(p); efektler.push({ m: p, omur: .5, tur: "toz", vx: (Math.random() - .5) * 1.5, vy: .6 });
  }
}
function halka(x, renk) {
  const m = new THREE.Mesh(new THREE.RingGeometry(.2, .35, 40), new THREE.MeshBasicMaterial({ color: renk, transparent: true, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set((x - 500) / 100, .05, 0); sahne.add(m);
  efektler.push({ m, omur: .6, tur: "halka" });
}
// Ozan'ın tokadı: kırmızı el izi + "ŞAAK!" (oyun içi özel ve bitiriş ortak)
function elIziDoku() {
  if (DOKU.__el) return DOKU.__el;
  const c = document.createElement("canvas"); c.width = 256; c.height = 256;
  const g = c.getContext("2d"); g.fillStyle = "#e0262f"; g.globalAlpha = .9;
  g.beginPath(); g.ellipse(128, 168, 62, 68, 0, 0, Math.PI * 2); g.fill();            // avuç
  const parmak = [[-58, -40, -.5, 70], [-28, -88, -.15, 92], [6, -98, 0, 100], [40, -88, .15, 92], [66, -50, .45, 74]];
  for (const [dx, dy, a, boy] of parmak) {
    g.save(); g.translate(128 + dx, 150 + dy); g.rotate(a);
    g.beginPath(); g.roundRect(-14, -boy / 2, 28, boy, 14); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (DOKU.__el = t);
}
function saakDoku() {
  if (DOKU.__saak) return DOKU.__saak;
  const c = document.createElement("canvas"); c.width = 512; c.height = 200;
  const g = c.getContext("2d"); g.font = "900 150px Bahnschrift, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 22; g.strokeStyle = "#120d12"; g.strokeText("ŞAAK!", 256, 104);
  g.fillStyle = "#ffc94a"; g.fillText("ŞAAK!", 256, 104);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (DOKU.__saak = t);
}
function tokatEfekti(x, y, buyuk) {
  const wx = (x - 500) / 100, wy = y / 100;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: saakDoku(), transparent: true, depthWrite: false }));
  s.position.set(wx, wy + .45, .9); s.scale.set(buyuk ? 1.9 : 1.3, buyuk ? .74 : .5, 1); s.material.rotation = .12; sahne.add(s);
  efektler.push({ m: s, omur: buyuk ? 1.1 : .7, maks: buyuk ? 1.1 : .7, s0: s.scale.clone(), tur: "saak" });
  const el = new THREE.Sprite(new THREE.SpriteMaterial({ map: elIziDoku(), transparent: true, depthWrite: false }));
  el.position.set(wx, wy - .1, .85); el.scale.set(.5, .5, 1); sahne.add(el);
  efektler.push({ m: el, omur: buyuk ? 1.1 : .7, maks: buyuk ? 1.1 : .7, s0: el.scale.clone(), tur: "saak" });
  halka(x, 0xffffff); kivilcim(x, y - 20, 0xffffff, true);
  darbeSesi(200, false); setTimeout(() => darbeSesi(120, true), 40);
  sarsinti = Math.max(sarsinti, buyuk ? .5 : .3); titret([100, 30, 60]);
}
function efektGuncelle(dt) {
  for (const e of efektler) {
    e.omur -= dt;
    if (e.tur === "kivilcim") { e.m.scale.multiplyScalar(1 + dt * 8); e.m.material.opacity = Math.max(0, e.omur * 5); }
    if (e.tur === "yildiz") { e.m.scale.multiplyScalar(1 + dt * 6); e.m.material.opacity = Math.max(0, e.omur * 7); }
    if (e.tur === "parca" || e.tur === "toz") {
      e.m.position.x += e.vx * dt; e.m.position.y += e.vy * dt; e.vy -= (e.tur === "parca" ? 9 : 0) * dt;
      e.m.material.opacity = Math.max(0, e.omur * (e.tur === "toz" ? 1 : 3));
      if (e.tur === "toz") e.m.scale.multiplyScalar(1 + dt * 1.5);
    }
    if (e.tur === "saak") { const g = 1 - e.omur / e.maks, k = g < .12 ? .6 + g / .12 * .5 : 1.1 - Math.min(.1, (g - .12)); e.m.scale.copy(e.s0).multiplyScalar(k); e.m.material.opacity = Math.min(1, e.omur * 2.5); }
    if (e.tur === "halka") { e.m.scale.multiplyScalar(1 + dt * 5.5); e.m.material.opacity = Math.max(0, e.omur * 1.7); }
    if (e.omur <= 0) sahne.remove(e.m);
  }
  for (let i = efektler.length - 1; i >= 0; i--) if (efektler[i].omur <= 0) efektler.splice(i, 1);
}
const mermiGorsel = new Map();
function mermiCiz(o) {
  const canli = new Set();
  o.mermi.forEach((m, i) => {
    const k = m.sahip + ":" + m.tur + ":" + i; canli.add(k);
    let s = mermiGorsel.get(k);
    if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mermiDoku(m.tur) })); s.scale.set(1.1, .55, 1); sahne.add(s); mermiGorsel.set(k, s); }
    s.position.set((m.x - 500) / 100, m.y / 100 + .3, .2);
  });
  for (const [k, s] of mermiGorsel) if (!canli.has(k)) { sahne.remove(s); mermiGorsel.delete(k); }
}

// ------------------------------------------------------------------ ses: üretilmiş efektler + karakterlerin klon sesleri
let ses = null;
function sesHazir() { try { ses = ses || new AudioContext(); if (ses.state === "suspended") ses.resume(); } catch (e) {} return ses; }
function bip(fr, sure, tur = "square", guc = .15) {
  const s = sesHazir(); if (!s) return;
  const o = s.createOscillator(), g = s.createGain();
  o.type = tur; o.frequency.value = fr; g.gain.value = guc;
  g.gain.exponentialRampToValueAtTime(.0001, s.currentTime + sure);
  o.connect(g).connect(s.destination); o.start(); o.stop(s.currentTime + sure);
}
let gurultu = null;
function darbeSesi(guc, blok) {   // gürültü patlaması + alçak tok vuruş
  const s = sesHazir(); if (!s) return;
  if (!gurultu) {
    gurultu = s.createBuffer(1, s.sampleRate * .3, s.sampleRate);
    const d = gurultu.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  }
  const n = s.createBufferSource(); n.buffer = gurultu;
  const f = s.createBiquadFilter(); f.type = blok ? "highpass" : "lowpass"; f.frequency.value = blok ? 2500 : 900 + guc * 6;
  const g = s.createGain(); g.gain.value = blok ? .25 : Math.min(.9, .35 + guc / 200);
  n.connect(f).connect(g).connect(s.destination); n.start();
  if (!blok) {
    const o = s.createOscillator(), og = s.createGain(); o.type = "sine";
    o.frequency.setValueAtTime(140, s.currentTime); o.frequency.exponentialRampToValueAtTime(45, s.currentTime + .18);
    og.gain.value = Math.min(.8, .3 + guc / 150); og.gain.exponentialRampToValueAtTime(.001, s.currentTime + .2);
    o.connect(og).connect(s.destination); o.start(); o.stop(s.currentTime + .22);
  }
}
const SESLER = {};
function sesYukle() {
  for (const [id, k] of Object.entries(KARAKTER)) {
    if (!k.ses) continue;
    for (const tur of Object.keys(k.ses)) {
      const a = new Audio("sesler/" + id + "_" + tur + ".mp3"); a.preload = "auto"; SESLER[id + "_" + tur] = a;
    }
  }
}
let konusan = null;
function konus(id, tur, gecikme = 0) {
  const a = SESLER[id + "_" + tur]; if (!a) return;
  setTimeout(() => {
    try { if (konusan && konusan !== a) konusan.volume = .35; a.currentTime = 0; a.volume = 1; a.play().catch(() => {}); konusan = a; } catch (e) {}
  }, gecikme);
}
function titret(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

// ------------------------------------------------------------------ girdi (dokunmatik + klavye)
const basili = new Set();      // basılı tutulanlar
const anlik = new Set();       // bu karede yeni basılanlar (saldırılar)
const SALDIRI = new Set(["YUMRUK", "TEKME", "OZEL", "FIRLAT"]);
function bas(t) { sesHazir(); if (!basili.has(t) && SALDIRI.has(t)) anlik.add(t); basili.add(t); }
function birak(t) { basili.delete(t); }
for (const el of document.querySelectorAll(".t")) {
  const t = el.dataset.t;
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add("bas"); bas(t); });
  const son = (e) => { el.classList.remove("bas"); birak(t); };
  el.addEventListener("pointerup", son); el.addEventListener("pointercancel", son); el.addEventListener("lostpointercapture", son);
}
const KLAVYE = { a: "SOL", d: "SAG", w: "YUKARI", s: "ASAGI", j: "YUMRUK", k: "TEKME", l: "BLOK", i: "OZEL", u: "FIRLAT",
                 arrowleft: "SOL", arrowright: "SAG", arrowup: "YUKARI", arrowdown: "ASAGI" };
addEventListener("keydown", (e) => { const t = KLAVYE[e.key.toLowerCase()]; if (t && !e.repeat) bas(t); });
addEventListener("keyup", (e) => { const t = KLAVYE[e.key.toLowerCase()]; if (t) birak(t); });
function girdiOku(yonum) {
  let b = 0;
  for (const t of basili) if (!SALDIRI.has(t)) b |= TUS[t];
  for (const t of anlik) b |= t === "FIRLAT" ? (TUS.YUMRUK | TUS.TEKME) : TUS[t];
  anlik.clear();
  return b;
}

// ------------------------------------------------------------------ ekranlar
function ekran(id) {
  for (const e of document.querySelectorAll(".ekran")) e.classList.toggle("acik", e.id === id);
  const oyunda = !id;
  $("hud").classList.toggle("acik", oyunda); $("tuslar").classList.toggle("acik", oyunda);
  document.body.classList.toggle("oyunda", oyunda);
}
let ag = null, mod = "cpu", secilen = [null, null], oyun = null, gorsel = [], benim = 0;

function secimEkrani() {
  ekran("e-sec");
  const kap = $("secim"); kap.innerHTML = "";
  for (const [id, k] of Object.entries(KARAKTER)) {
    if (!KAYNAK[id]) continue;
    const d = document.createElement("div"); d.className = "kart"; d.dataset.id = id;
    d.innerHTML = `<img src="kaynak/${id}_portre.jpg" alt=""><b>${k.ad}</b><span>Özel: ${k.ozel.ad}</span>`;
    d.onclick = () => karakterSec(id);
    kap.appendChild(d);
  }
  $("sec-durum").textContent = mod === "cpu" ? "Rakip rastgele seçilecek." : "Rakibin seçmesi bekleniyor…";
  $("zorluk-sec").classList.toggle("acik", mod === "cpu");
  zorlukBoya();
}
// bilgisayar rakibin zorluğu (tarayıcıda hatırlanır; ?zorluk=1-3 ile de verilebilir)
let zorluk = 2;
try { zorluk = +(localStorage.getItem("koz-zorluk") || 2) || 2; } catch (e) {}
function zorlukBoya() { for (const b of document.querySelectorAll("#zorluk-sec button")) b.classList.toggle("secili", +b.dataset.z === zorluk); }
for (const b of document.querySelectorAll("#zorluk-sec button")) b.onclick = () => {
  zorluk = +b.dataset.z; zorlukBoya();
  try { localStorage.setItem("koz-zorluk", zorluk); } catch (e) {}
};
function kartlariBoya() {
  for (const d of document.querySelectorAll(".kart")) {
    d.classList.toggle("sec", d.dataset.id === secilen[benim]);
    d.classList.toggle("rakip", d.dataset.id === secilen[1 - benim]);
  }
}
function karakterSec(id) {
  secilen[benim] = id; kartlariBoya();
  if (mod === "cpu") {
    const ids = Object.keys(KAYNAK).filter((x) => x !== id);
    secilen[1] = ids.length ? ids[Math.floor(Math.random() * ids.length)] : id;
    setTimeout(() => vsBaslat(secilen[0], secilen[1]), 250);
  } else {
    ag.gonder({ t: "kim", id });
    hostBaslatKontrol();
  }
}
function hostBaslatKontrol() {
  if (benim === 0 && secilen[0] && secilen[1]) {
    ag.gonder({ t: "basla", k: secilen });
    vsBaslat(secilen[0], secilen[1]);
  }
}

// VS giriş ekranı: iki karakterin asıl çizimi karşılıklı kayar, ortada VS, kendi sesleriyle giriş lafları
const VS_SURE = 3300;
function vsBaslat(k0, k1) {
  const e = $("e-vs");
  for (const [i, k] of [[0, k0], [1, k1]]) { $("vs-img" + i).src = "kaynak/" + k + "_portre.jpg"; $("vs-ad" + i).textContent = KARAKTER[k].ad; }
  ekran("__yok"); e.classList.remove("cikis"); e.classList.remove("acik"); void e.offsetWidth; e.classList.add("acik");
  sesHazir();
  setTimeout(() => darbeSesi(40, true), 80); setTimeout(() => darbeSesi(40, true), 200);
  setTimeout(() => { darbeSesi(130, false); sarsinti = .1; titret(60); }, 600);
  konus(k0, "giris", 900); konus(k1, "giris", 2100);
  setTimeout(() => e.classList.add("cikis"), VS_SURE - 350);
  setTimeout(() => { e.classList.remove("acik", "cikis"); oyunBaslat(k0, k1); }, VS_SURE);
}

$("b-cpu").onclick = () => { mod = "cpu"; benim = 0; secilen = [null, null]; secimEkrani(); };
$("b-kur").onclick = () => {
  mod = "ag"; benim = 0; secilen = [null, null];
  ag = agKur(); $("kod").textContent = ag.odaKur(); $("kur-durum").textContent = "Bağlantı bekleniyor…"; ekran("e-kur");
};
$("b-katil").onclick = () => { ekran("e-katil"); $("kod-gir").value = ""; $("katil-durum").textContent = ""; };
$("kod-gir").onkeydown = (e) => { if (e.key === "Enter") $("b-baglan").click(); };
$("b-baglan").onclick = () => {
  const kod = $("kod-gir").value.trim();
  if (!/^\d{4}$/.test(kod)) { $("katil-durum").textContent = "4 haneli kodu yaz."; return; }
  mod = "ag"; benim = 1; secilen = [null, null];
  ag = agKur(); ag.odayaKatil(kod); $("katil-durum").textContent = "Bağlanıyor…";
};
for (const b of document.querySelectorAll("[data-geri]")) b.onclick = () => anaMenu();
$("b-tekrar").onclick = () => {
  if (mod === "cpu") vsBaslat(secilen[0], secilen[1]);
  else if (benim === 0) { ag.gonder({ t: "basla", k: secilen }); vsBaslat(secilen[0], secilen[1]); }
  else $("son-yazi").textContent = "Oda sahibi başlatacak";
};
function anaMenu() { if (ag) { ag.kapat(); ag = null; } oyunTemizle(); ekran("e-ana"); }

function agKur() {
  const a = new Ag();
  a.on("bagli", () => { $("durumag").textContent = "bağlı"; secimEkrani(); });
  a.on("mesaj", (m) => {
    if (m.t === "kim") { secilen[1 - benim] = m.id; kartlariBoya(); hostBaslatKontrol(); }
    if (m.t === "basla") { secilen = m.k; vsBaslat(m.k[0], m.k[1]); }
  });
  a.on("koptu", () => { duyuru("Bağlantı koptu"); setTimeout(anaMenu, 1800); });
  a.on("hata", (e) => {
    const t = String(e && (e.type || e.message) || e);
    const mesaj = t.includes("peer-unavailable") ? "Bu kodla oda yok." : "Bağlantı hatası: " + t;
    $("katil-durum").textContent = mesaj; $("kur-durum").textContent = mesaj;
  });
  return a;
}

// ------------------------------------------------------------------ oyun döngüsü
let donmus = false, kare = 0, birikim = 0, sonZaman = 0, yerelGirdi = new Map(), rastgele = null, duyuruSure = 0;
function duyuru(m, sn = 1.4) { $("duyuru").textContent = m; duyuruSure = sn; }
function oyunTemizle() { fatalTemizle(); for (const g of gorsel) g.kaldir(); gorsel = []; oyun = null; koOdak = null; }

function oyunBaslat(k0, k1) {
  oyunTemizle();
  oyun = yeniOyun(k0, k1);
  gorsel = [new Gorsel(k0), new Gorsel(k1)];
  $("ad0").textContent = KARAKTER[k0].ad; $("ad1").textContent = KARAKTER[k1].ad;
  kare = 0; birikim = 0; yerelGirdi = new Map();
  if (ag) ag.sifirla();
  let tohum = 12345; rastgele = () => ((tohum = (tohum * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  ekran(null);
  duyuru("RAUND 1", 1.4); bip(440, .3);
  zamanOlcek = 1; sarsinti = 0; koOdak = null;      // giriş lafları VS ekranında söylendi
}

function birKare() {
  // girdiler: yerel girdi GECIKME kare sonrası için kaydedilir (ağda), yerelde direkt
  if (mod === "ag") {
    const hedef = kare + GECIKME;
    if (!yerelGirdi.has(hedef)) {
      yerelGirdi.set(hedef, girdiOku());
      const gecmis = [];
      for (let k = hedef - 8; k <= hedef; k++) if (yerelGirdi.has(k)) gecmis.push([k, yerelGirdi.get(k)]);
      ag.girdiGonder(gecmis);
    }
    const ben = kare < GECIKME ? 0 : yerelGirdi.get(kare);
    const o = kare < GECIKME ? 0 : ag.uzak.get(kare);
    if (o === undefined) return false;               // rakibin girdisi gelmedi: bekle
    const g = benim === 0 ? [ben, o] : [o, ben];
    ilerle(oyun, g[0], g[1]);
    yerelGirdi.delete(kare - 30); ag.uzak.delete(kare - 30);
  } else {
    ilerle(oyun, girdiOku(), PARAM.get("cpu") === "0" ? 0 : yapayZeka(oyun, 1, rastgele, +(PARAM.get("zorluk") || zorluk)));
  }
  kare++;
  olaylariIsle(oyun.olaylar);
  return true;
}

let zamanOlcek = 1, yavasSure = 0, sarsinti = 0, koOdak = null, komboSure = 0;

// ------------------------------------------------------------------ bitiriş (fatality) sahneleri
// Her karakterin kendi esprisine göre 4.5 sn'lik sahne. Oyun mantığı sahne boyunca iki tarafı kilitler (sim.js BITIR).
let fatal = null;
const FATAL_AD = {
  ozgur: "LAF YAĞMURU", onat: "KÜLE DÖNDÜN", ozcan: "ÖLÜM RAPORU", koca: "SONSUZ REELS",
  talat: "DEDİKODU SELİ", yagmur: "TAŞ BAKIŞ", cagatay: "REZONANS", ozan: "KÜRT TOKADI", ediz: "HESAP GELDİ", ezgi: "YANLIŞ SİPARİŞ",
};
const FATAL_YAZI = {
  ozgur: ["#@%!", "EZİK", "OTUR", "YİĞENİM", "LAN", "BOŞ"], talat: ["ZEYNEP DEDİ Kİ", "DUYDUN MU", "ESKİN", "OHA", "VALLA"],
  ediz: ["HESAP", "+KDV", "SERVİS", "BAHŞİŞ"], ezgi: ["SİPARİŞ", "YANLIŞ", "SOĞUK", "İADE YOK"],
};
function yaziSprite(metin, x, y, boy = .5) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: yaziDoku(metin.length > 7 ? metin.slice(0, 12) : metin, "#111", "#fff"),
    transparent: true, depthWrite: false }));
  s.scale.set(boy * 2, boy, 1); s.position.set(x, y, .6); sahne.add(s); return s;
}
function fatalBaslat(e) {
  const kazanan = gorsel[e.i], kurban = gorsel[e.kurban];
  fatal = { kim: e.kim, t: 0, kazanan, kurban, obj: [], adim: 0, kx: (oyun.d[e.kurban].x - 500) / 100,
            yon: oyun.d[e.i].x < oyun.d[e.kurban].x ? 1 : -1 };
  kurban.ek = { x: 0, y: 0, rz: 0, sx: 1 };
  $("karart").classList.add("acik"); $("tuslar").classList.remove("acik");   // sahne sırasında tuşlar gizlenir
  duyuru("", .01);
  konus(e.kim, "ozel", 250);
  bip(90, 1.2, "sawtooth", .2);
  sarsinti = .1;
}
// --- sahne yardımcıları: fiziksel parçalar, ateş, elektrik, damga, EKG
function fatalEkle(o, omur, vx = 0, vy = 0, don = 0, ek = {}) { fatal.obj.push(Object.assign({ o, omur, vx, vy, don, g: don ? 9 : 0 }, ek)); return o; }
function parca(x, y, renk, boyut, vx, vy, omur = 2.2, sekil = "kutu") {
  const geo = sekil === "kure" ? new THREE.SphereGeometry(boyut / 2, 6, 5) : new THREE.BoxGeometry(boyut, boyut * (sekil === "serit" ? .25 : 1), boyut);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: renk, roughness: .8 }));
  m.position.set(x, y, (Math.random() - .5) * .4); sahne.add(m);
  return fatalEkle(m, omur, vx, vy, (Math.random() - .5) * 12, { g: 9, zemin: true });
}
function isikParca(x, y, renk, boy, vx, vy, omur, ek = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: yildizDoku, color: renk, transparent: true, depthWrite: false,
    blending: ek.koyu ? THREE.NormalBlending : THREE.AdditiveBlending }));
  s.scale.set(boy, boy, 1); s.position.set(x, y, .45 + Math.random() * .1); sahne.add(s);
  return fatalEkle(s, omur, vx, vy, 0, Object.assign({ solgun: omur }, ek));
}
function damga(metin, x, y) {     // kırmızı mühür (EX)
  const c = document.createElement("canvas"); c.width = 256; c.height = 160;
  const g = c.getContext("2d");
  g.strokeStyle = "#d61f2c"; g.lineWidth = 12; g.strokeRect(14, 14, 228, 132);
  g.fillStyle = "#d61f2c"; g.font = "bold 96px Bahnschrift, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(metin, 128, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.material.rotation = -.25; s.position.set(x, y, .8); s.scale.set(4, 2.5, 1); sahne.add(s);
  return fatalEkle(s, 99, 0, 0, 0, { damga: true });
}
function elektrik(a, b, renk = 0x9fe8ff) {   // a'dan b'ye titreyen şimşek
  const n = 14, pts = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, p = a.clone().lerp(b, k);
    if (i > 0 && i < n) { p.x += (Math.random() - .5) * .25; p.y += (Math.random() - .5) * .25; p.z += (Math.random() - .5) * .15; }
    pts.push(p);
  }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: renk, transparent: true, blending: THREE.AdditiveBlending }));
  sahne.add(l); return fatalEkle(l, .06);
}
function yaziKutusu(metin, x, y) {   // üstünde yazı olan 3B blok (Özgür'ün dev "OTUR"u)
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d"); g.fillStyle = "#f6f1e7"; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#111"; g.lineWidth = 16; g.strokeRect(8, 8, 496, 240);
  g.fillStyle = "#111"; g.font = "bold 170px Bahnschrift, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(metin, 256, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const yan = new THREE.MeshStandardMaterial({ color: 0xe8e0d0 }), on = new THREE.MeshStandardMaterial({ map: t });
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, .85, .6), [yan, yan, yan, yan, on, yan]);
  m.position.set(x, y, .1); sahne.add(m); return fatalEkle(m, 99);
}
let ekg = null;
function ekgBaslat() {
  ekg = document.createElement("canvas"); ekg.width = 600; ekg.height = 120; ekg.className = "ekg";
  document.body.appendChild(ekg); ekg.nokta = []; ekg.t = 0;
}
function ekgCiz(dt, duz) {
  if (!ekg) return;
  ekg.t += dt;
  const x = (ekg.t * 260) % 600, faz = (ekg.t % .8) / .8;
  let y = 60;
  if (!duz) { if (faz > .1 && faz < .14) y = 20; else if (faz >= .14 && faz < .18) y = 100; else if (faz >= .18 && faz < .22) y = 45; }
  ekg.nokta.push([x, y]); if (ekg.nokta.length > 160) ekg.nokta.shift();
  const g = ekg.getContext("2d"); g.clearRect(0, 0, 600, 120);
  g.strokeStyle = duz ? "#ff4040" : "#42ff8a"; g.lineWidth = 4; g.shadowColor = g.strokeStyle; g.shadowBlur = 10;
  g.beginPath(); let onceki = null;
  for (const [px, py] of ekg.nokta) { if (onceki !== null && px < onceki) g.moveTo(px, py); else g.lineTo(px, py); onceki = px; }
  g.stroke();
}
function ekgBitir() { if (ekg) { ekg.remove(); ekg = null; } }
function uzunBip(fr, sure) {
  const s = sesHazir(); if (!s) return;
  const o = s.createOscillator(), g = s.createGain(); o.type = "sine"; o.frequency.value = fr; g.gain.value = .12;
  g.gain.setValueAtTime(.12, s.currentTime + sure - .1); g.gain.linearRampToValueAtTime(0, s.currentTime + sure);
  o.connect(g).connect(s.destination); o.start(); o.stop(s.currentTime + sure);
}
function patlamaSesi(yuksek) {
  const s = sesHazir(); if (!s) return;
  darbeSesi(yuksek ? 60 : 160, !!yuksek);
  if (yuksek) bip(1400, .15, "square", .08);
}

function fatalGuncelle(dt) {
  if (!fatal) return;
  const F = fatal, t = (F.t += dt), K = F.kurban.ek, kx = F.kx;
  const elX = kx - F.yon * .45;               // kazananın eli (kurbana dönük)
  const her = (aralik, fn) => { const n = Math.floor(t / aralik); if (n > (F.son ?? -1)) { F.son = n; fn(n); } };
  const bir = (ad, zaman, fn) => { if (t >= zaman && !F[ad]) { F[ad] = true; fn(); } };
  switch (F.kim) {
    case "ozgur": {                              // LAF YAĞMURU: laflar çarpar, sonunda dev "OTUR" bloğu ezer
      const yaz = FATAL_YAZI.ozgur;
      if (t > .3 && t < 2.1) her(.12, (n) => {
        const s = yaziSprite(yaz[n % yaz.length], elX, 1.2 + Math.random() * .7, .3 + Math.random() * .15);
        fatalEkle(s, .5, F.yon * 3.2, (Math.random() - .5));
        if (n % 2) { kivilcim(kx * 100 + 500, 110 + Math.random() * 60, 0xffffff, false); darbeSesi(20, false); K.sy = .9; }
      });
      if (t < 2.4) { K.sy = (K.sy ?? 1) + (1 - (K.sy ?? 1)) * Math.min(1, dt * 10); K.sx = 1; }
      bir("blok", 2.1, () => { F.blok = yaziKutusu("OTUR", kx, 7); F.blokVy = 0; uzunBip(220, .3); });
      if (F.blok && !F.ezdi) {
        F.blokVy -= 30 * dt; F.blok.position.y += F.blokVy * dt; F.blok.rotation.z = Math.sin(t * 3) * .05;
        if (F.blok.position.y <= .5) {
          F.ezdi = true; F.blok.position.y = .5; F.blok.rotation.z = 0; K.sy = .07; K.sx = 1.6;
          sarsinti = .45; titret([120]); patlamaSesi();
          for (let i = 0; i < 26; i++) isikParca(kx + (Math.random() - .5) * 2, .1, 0xcfc6bb, .35, (Math.random() - .5) * 5, Math.random() * 1.5, .9, { koyu: true });
        }
      }
      if (F.ezdi) { F.blok.position.y = .5 + Math.abs(Math.sin((t - 2.6) * 9)) * .06 * Math.max(0, 1 - (t - 2.6) * 2); K.sy = .07; K.sx = 1.6; }
      break;
    }
    case "onat": {                               // ÇAKMAK: alev sarar, kömürleşir, küle dönüp dağılır
      bir("cak", .3, () => { isikParca(elX, 1.25, 0xffaa30, .5, 0, 0, .4); bip(1800, .05, "square", .06); });
      if (t > .5 && t < 2.5) {
        her(.025, () => {
          const y = .1 + Math.random() * Math.min(1.9, (t - .5) * 1.6);
          isikParca(kx + (Math.random() - .5) * .7, y, Math.random() < .5 ? 0xff5a10 : 0xffc040, .3 + Math.random() * .3,
            (Math.random() - .5) * .4, 1 + Math.random() * 1.5, .45);
        });
        if (Math.random() < dt * 8) darbeSesi(15, true);
      }
      bir("kor", 1.3, () => { F.kurban.renkle(.07, .055, .05); sarsinti = .12; });
      if (t > 1.3 && t < 2.5) K.x = (Math.random() - .5) * .04;
      bir("kul", 2.5, () => {
        K.gizle = true; sarsinti = .3; patlamaSesi();
        for (let i = 0; i < 70; i++) parca(kx + (Math.random() - .5) * .6, .1 + Math.random() * 1.7, Math.random() < .6 ? 0x1a1614 : 0x3a332e,
          .05 + Math.random() * .08, (Math.random() - .5) * 2.4, Math.random() * 1.5, 2.2);
        for (let i = 0; i < 18; i++) isikParca(kx + (Math.random() - .5) * .8, .3 + Math.random() * 1.4, 0x5a5550, .6, (Math.random() - .5) * .4, .5 + Math.random() * .5, 1.6, { koyu: true, buyu: .8 });
      });
      if (t > 2.5 && t < 3.3) her(.05, () => isikParca(kx + (Math.random() - .5) * .5, .1, 0xff6020, .15, (Math.random() - .5) * .3, .8, .5));
      break;
    }
    case "ozcan": {                              // ÖLÜM RAPORU: şok cihazı, röntgen, EKG düz çizgi, kırmızı EX mührü
      bir("ekg", .2, () => ekgBaslat());
      ekgCiz(dt, t > 1.7);
      if (t > .35 && t < 1.65) {
        const a = new THREE.Vector3(elX, 1.25, .2), b = new THREE.Vector3(kx, 1.15 + (Math.random() - .5) * .3, .2);
        elektrik(a, b); if (Math.random() < .5) elektrik(a, b, 0xffffff);
        F.kurban.xray(Math.floor(t / .07) % 2 === 0);
        K.x = (Math.random() - .5) * .08; K.y = Math.random() * .05;
        if (Math.random() < dt * 14) bip(90 + Math.random() * 60, .05, "sawtooth", .08);
        her(.09, () => isikParca(kx + (Math.random() - .5) * .4, 1 + Math.random() * .6, 0x9fe8ff, .25, (Math.random() - .5) * 3, (Math.random() - .5) * 3, .25));
      }
      bir("son", 1.65, () => { F.kurban.xray(false); K.x = 0; K.y = 0; sarsinti = .35; patlamaSesi(); isikParca(kx, 1.1, 0xffffff, 3.5, 0, 0, .25); });
      bir("bip", 1.75, () => uzunBip(880, 1.6));
      if (t > 1.8) { const a = Math.min(1.55, (t - 1.8) * 4); K.rz = a * F.yon; K.y = .17 * a / 1.55; }
      bir("dusus", 2.2, () => { sarsinti = .15; darbeSesi(80, false); for (let i = 0; i < 10; i++) isikParca(kx + (Math.random() - .5) * 1.4, .1, 0xcfc6bb, .3, (Math.random() - .5) * 2, .5, .7, { koyu: true }); });
      bir("ex", 2.7, () => { F.ex = damga("EX", kx + F.yon * .2, .55); F.exT = 0; darbeSesi(90, false); sarsinti = .12; });
      if (F.ex) { F.exT += dt; const k = Math.max(1, 3 - F.exT * 12); F.ex.scale.set(.8 * k, .5 * k, 1); }
      break;
    }
    case "koca": {                               // SONSUZ REELS: telefondan reels dalgaları, kurban burgu gibi dönüp yere gömülür
      bir("tel", .25, () => {                    // elde tutulan telefon: siyah kasa + reels ekranı (canvas)
        const c = document.createElement("canvas"); c.width = 128; c.height = 240;
        const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
        const ekran = new THREE.MeshBasicMaterial({ map: tex }), kasa = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: .3, metalness: .4 });
        F.tel = new THREE.Mesh(new THREE.BoxGeometry(.2, .38, .025), [kasa, kasa, kasa, kasa, ekran, kasa]);
        F.tel.position.set(elX - F.yon * .05, 1.3, .35); F.tel.rotation.y = -F.yon * .5;
        sahne.add(F.tel); fatalEkle(F.tel, 99); F.telC = c; F.telTex = tex;
        F.isik = new THREE.PointLight(0xff3399, 2.5, 2.5); F.isik.position.copy(F.tel.position); sahne.add(F.isik); fatalEkle(F.isik, 99);
      });
      if (F.tel) {                               // ekranda dönen reels: renk geçişi, kalp, beğeni sayısı
        const g = F.telC.getContext("2d"), h = (t * 140) % 360;
        const gr = g.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, `hsl(${h},90%,55%)`); gr.addColorStop(1, `hsl(${(h + 80) % 360},90%,40%)`);
        g.fillStyle = gr; g.fillRect(0, 0, 128, 240);
        g.fillStyle = "#fff"; g.font = "bold 22px sans-serif"; g.fillText("Reels", 10, 28);
        g.font = "bold 30px sans-serif"; g.fillText("♥", 92, 150 + Math.sin(t * 9) * 4); g.font = "bold 14px sans-serif";
        g.fillText(Math.floor(1000 + t * 9000) + "", 84, 172);
        g.beginPath(); g.moveTo(52, 100); g.lineTo(52, 140); g.lineTo(84, 120); g.fill();
        F.telTex.needsUpdate = true;
        F.isik.color.setHSL(h / 360, 1, .55); F.tel.position.y = 1.3 + Math.sin(t * 3) * .02;
      }
      if (t > .5 && t < 2.6) her(.16, () => {
        const h = new THREE.Mesh(new THREE.RingGeometry(.12, .2, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(Math.random(), 1, .6),
          transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        h.position.set(elX, 1.3, .35); h.rotation.y = Math.PI / 2; sahne.add(h);
        fatalEkle(h, .55, F.yon * 1.3, 0, 0, { buyu: 3, solgun: .55 });
      });
      if (t > 1) {                               // hipnoz: hızlanarak döner ve yere burgu gibi girer
        const hiz = Math.min(40, (t - 1) * 18); F.donus = (F.donus || 0) + hiz * dt; K.ry = F.donus;
        if (t > 1.9) { K.y = -Math.min(2.2, (t - 1.9) * 1.4); sarsinti = Math.max(sarsinti, .05);
          her(.03, () => isikParca(kx + (Math.random() - .5) * .9, .05, 0xb8aea2, .3, (Math.random() - .5) * 4, 1 + Math.random() * 2, .6, { koyu: true }));
          if (Math.random() < dt * 10) darbeSesi(10, true); }
      }
      bir("dus", 3.2, () => { if (F.tel) { F.telVy = 0; } });
      if (F.telVy !== undefined && F.tel.position.y > .05) { F.telVy -= 15 * dt; F.tel.position.y = Math.max(.04, F.tel.position.y + F.telVy * dt); F.tel.rotation.x = -1.5; }
      break;
    }
    case "talat": case "ediz": case "ezgi": {    // DEDİKODU SELİ: dedikodu doldukça şişer, sonunda konfetiye patlar
      const yaz = FATAL_YAZI[F.kim];
      if (t > .3 && t < 2.3) her(.14, (n) => {
        const s = yaziSprite(yaz[n % yaz.length], elX, 1.3 + Math.random() * .5, .3);
        fatalEkle(s, .4, F.yon * 3, (Math.random() - .5) * .6);
        if (n % 2) { F.sis = (F.sis || 1) + .09; bip(300 + n * 25, .06, "triangle", .07); }
      });
      if (t < 2.5) { const w = Math.sin(t * 18) * .04 * (F.sis || 1); K.sx = (F.sis || 1) + w; K.sy = 1 + ((F.sis || 1) - 1) * .45 - w; K.y = 0; }
      bir("pat", 2.5, () => {
        K.gizle = true; sarsinti = .35; patlamaSesi(true); titret([90]);
        const renkler = [0xff4060, 0xffd24a, 0x42c8ff, 0x7dff8a, 0xc06aff, 0xffffff];
        for (let i = 0; i < 90; i++) parca(kx + (Math.random() - .5) * .5, .4 + Math.random() * 1.3, renkler[i % renkler.length], .09, (Math.random() - .5) * 6, 1 + Math.random() * 5, 2.4, "serit");
        for (let i = 0; i < 6; i++) { const s = yaziSprite(yaz[i % yaz.length], kx, 1.2, .3); fatalEkle(s, .9, (Math.random() - .5) * 5, 2 + Math.random() * 3); }
        isikParca(kx, 1.1, 0xffffff, 3, 0, 0, .2);
      });
      break;
    }
    case "yagmur": {                             // TAŞ BAKIŞ: taşa döner ve parçalanır
      bir("tas", .8, () => { F.kurban.renkle(.55, .55, .58); sarsinti = .08; bip(60, .6, "triangle", .2); });
      if (t > .8 && t < 2.4) K.x = (Math.random() - .5) * .02 * (t - .8);
      bir("kirik", 2.4, () => {
        K.gizle = true; sarsinti = .3; patlamaSesi();
        for (let i = 0; i < 46; i++) parca(kx + (Math.random() - .5) * .5, .2 + Math.random() * 1.6, i % 3 ? 0x8a8a90 : 0x6e6e74,
          .08 + Math.random() * .1, (Math.random() - .5) * 4, Math.random() * 4, 2.4);
        for (let i = 0; i < 12; i++) isikParca(kx + (Math.random() - .5) * .8, .3 + Math.random() * 1.2, 0xa0a0a6, .5, (Math.random() - .5), .4, 1.2, { koyu: true, buyu: .6 });
      });
      break;
    }
    case "ozan": {                               // KÜRT TOKADI: el kızarıp yüklenir, tek tokat, kurban fırıl fırıl camlara yapışır
      if (t < 1.3) {                             // yükleme: elde büyüyen kızıl parıltı, kurban titreyerek bekler
        const g = t / 1.3;
        her(.07, () => isikParca(elX + (Math.random() - .5) * .5, 1.35 + (Math.random() - .5) * .5, 0xff3a2a, .18, -(Math.random() - .5) * 1.5 + (elX - kx) * 0, (Math.random() - .5) * 1.5, .3));
        if (!F.yuk) F.yuk = isikParca(elX, 1.35, 0xff5030, .3, 0, 0, 99, { solgun: 0 });
        F.yuk.scale.setScalar(.3 + g * 1.1);
        K.x = (Math.random() - .5) * .03 * g; sarsinti = Math.max(sarsinti, g * .05);
        her(.13, (n) => bip(180 + n * 40, .08, "sawtooth", .05));
      }
      bir("tokat", 1.3, () => {
        if (F.yuk) { const n = F.obj.find((n) => n.o === F.yuk); if (n) n.omur = 0; }
        tokatEfekti(kx * 100 + 500, 150, true);
        isikParca(kx, 1.3, 0xffffff, 6, 0, 0, .18);
        zamanOlcek = .25; yavasSure = .5;
        F.ucus = 0;
      });
      if (F.ucus !== undefined && !F.carpti) {   // fırıl fırıl dönerek arka plandaki cama doğru uçar
        F.ucus += dt; const u = Math.min(1, F.ucus / 1.1);
        K.ry = (K.ry || 0) + dt * 38; K.x = F.yon * u * 1.6; K.z = -u * 3.9; K.y = Math.sin(u * Math.PI) * .9 + u * .25;
        her(.04, () => isikParca(kx + K.x, 1 + K.y, 0xffe0a0, .22, 0, 0, .35));
        if (u >= 1) {
          F.carpti = true; K.ry = 0; K.rz = 0; sarsinti = .3; patlamaSesi(); titret([80]);
          const c = document.createElement("canvas"); c.width = c.height = 256;
          const g = c.getContext("2d"); g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 4;
          for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + Math.random() * .3; let x = 128, y = 128; g.beginPath(); g.moveTo(x, y);
            for (let k = 0; k < 5; k++) { x += Math.cos(a + (Math.random() - .5) * .6) * 26; y += Math.sin(a + (Math.random() - .5) * .6) * 26; g.lineTo(x, y); } g.stroke(); }
          for (let r = 30; r < 110; r += 36) { g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.globalAlpha = .5; g.stroke(); g.globalAlpha = 1; }
          const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
          const cat = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false }));
          cat.position.set(kx + K.x, 1.15, -4.2); cat.scale.set(2.4, 2.4, 1); sahne.add(cat); fatalEkle(cat, 99);
          for (let i = 0; i < 26; i++) parca(kx + K.x + (Math.random() - .5) * .6, 1.15, 0xcfeaff, .06 + Math.random() * .06,
            (Math.random() - .5) * 3, Math.random() * 2, 2, "serit");
          F.kayma = 0;
        }
      }
      if (F.kayma !== undefined) {               // camdan yavaşça aşağı kayar, iz bırakır
        F.kayma += dt; K.rz = Math.sin(F.kayma * 2) * .08;
        K.y = Math.max(-.2, K.y - dt * (.25 + F.kayma * .6));
        if (!F.iz) { F.iz = true;
          const el = new THREE.Sprite(new THREE.SpriteMaterial({ map: elIziDoku(), transparent: true, depthWrite: false }));
          el.position.set(kx + K.x + F.yon * .9, 1.7, -4.15); el.scale.set(1.1, 1.1, 1); el.material.rotation = -.2 * F.yon; sahne.add(el); fatalEkle(el, 99); }
      }
      break;
    }
    case "cagatay": default: {                   // REZONANS: jöle gibi titrer, göğe fırlar, yıldız olup parlar
      if (t < 2.4) {
        her(.28, () => { halka(kx * 100 + 500, 0x9af0ff); darbeSesi(30 + t * 15, false); });
        const g = Math.min(1, t / 2.2), w = Math.sin(t * 46) * .22 * g;
        K.sx = 1 + w; K.sy = 1 - w * .8; K.x = (Math.random() - .5) * .06 * g; sarsinti = Math.max(sarsinti, g * .08);
        if (Math.random() < dt * 30 * g) isikParca(kx + (Math.random() - .5) * .6, .2 + Math.random() * 1.5, 0x9af0ff, .2, (Math.random() - .5) * 2, (Math.random() - .5) * 2, .3);
      }
      bir("firla", 2.4, () => { K.sx = 1; K.sy = 1; K.x = 0; patlamaSesi(); sarsinti = .3; halka(kx * 100 + 500, 0xffffff); });
      if (t > 2.4) { K.y += dt * (7 + (t - 2.4) * 20); K.rz += dt * 14; }
      bir("yildiz", 3.15, () => { K.gizle = true; isikParca(kx + .3, 4.2, 0xffffff, 1.2, 0, 0, .7); bip(1900, .3, "sine", .12); });
      break;
    }
  }
  // geçici nesneleri yürüt: hız, yerçekimi, zeminde sekme, dönme, büyüme, solma
  for (const n of F.obj) {
    if (n.omur > 50 && !n.damga) continue;
    if (n.omur < 50) n.omur -= dt;
    const p = n.o.position;
    p.x += n.vx * dt; p.y += n.vy * dt; n.vy -= (n.g || 0) * dt;
    if (n.zemin && p.y < .05) { p.y = .05; n.vy = Math.abs(n.vy) * .35; n.vx *= .7; n.don *= .6; }
    if (n.don) { n.o.rotation.x += n.don * dt; n.o.rotation.y += n.don * .7 * dt; }
    if (n.buyu) n.o.scale.multiplyScalar(1 + n.buyu * dt);
    if (n.o.material && !Array.isArray(n.o.material)) {
      if (n.solgun) { n.o.material.transparent = true; n.o.material.opacity = Math.max(0, n.omur / n.solgun); }
      else if (n.omur < .4 && n.omur < 50) { n.o.material.transparent = true; n.o.material.opacity = Math.max(0, n.omur / .4); }
    }
    if (n.omur <= 0) sahne.remove(n.o);
  }
  F.obj = F.obj.filter((n) => n.omur > 0);
  if (t > 3.4 && !F.yazi) {
    F.yazi = true;
    duyuru(FATAL_AD[F.kim] || "BİTİRİŞ", 3); $("duyuru").classList.add("fatal");
    konus(F.kim, "zafer", 300);
  }
}
function fatalTemizle() {
  if (!fatal) return;
  for (const n of fatal.obj) sahne.remove(n.o);
  fatal = null; ekgBitir(); $("karart").classList.remove("acik"); $("duyuru").classList.remove("fatal");
}
function komboGoster(saldiran, n) {
  const el = $("kombo"); if (!el) return;
  el.textContent = n + " VURUŞ!"; el.className = "kombo acik " + (saldiran === 0 ? "sol" : "sag"); komboSure = 1.1;
}
function olaylariIsle(ol) {
  for (const e of ol) {
    if (e.tur === "vurus") {
      kivilcim(e.x, e.y, e.agir ? 0xffb030 : 0xffe080, e.agir || e.guc > 70);
      darbeSesi(e.guc, false);
      sarsinti = Math.max(sarsinti, e.agir ? .16 : .06);
      if (gorsel[e.i]) gorsel[e.i].parla = .12;
      if (e.kombo >= 2) komboGoster(1 - e.i, e.kombo);
      if (mod !== "ag" || e.i === benim) titret(e.agir ? 70 : 30);
      else titret(15);
    }
    if (e.tur === "tokat") tokatEfekti(e.x, e.y, false);
    if (e.tur === "blok") { kivilcim(e.x, e.y, 0x7ab8ff, false); darbeSesi(20, true); sarsinti = Math.max(sarsinti, .03); }
    if (e.tur === "bos") bip(220, .08, "triangle", .08);
    if (e.tur === "zincir") bip(700 + (e.s === "bitis" ? 300 : 0), .05, "square", .05);
    if (e.tur === "kalk") toz(oyun.d[e.i].x);
    if (e.tur === "ozel") {
      duyuru(KARAKTER[e.kim].ozel.ad.toUpperCase() + "!", .9); bip(300, .4, "triangle", .2);
      konus(e.kim, "ozel");
      if (KARAKTER[e.kim].ozel.tur === "dalga") setTimeout(() => oyun && halka(oyun.d[e.i].x, 0x9af0ff), 260);
    }
    if (e.tur === "raund") {
      duyuru(e.kazanan < 0 ? "BERABERE" : (e.ko ? "K.O." : "SÜRE BİTTİ"), 2); bip(110, .7, "sawtooth", .25);
      if (e.ko) {                                  // nakavtta ağır çekim ve kaybedene kamera
        zamanOlcek = .3; yavasSure = 1.3; sarsinti = .25; titret([80, 40, 120]);
        koOdak = e.kazanan >= 0 ? 1 - e.kazanan : null;
        if (oyun && koOdak !== null) toz(oyun.d[koOdak].x);
      }
      if (e.kazanan >= 0 && oyun) konus(oyun.d[e.kazanan].kim, "zafer", 1400);
    }
    if (e.tur === "raundBasla") { koOdak = null; for (const g of gorsel) if (g) g.giris = 1.6; konus(oyun.d[0].kim, "giris", 300); }
    if (e.tur === "bitirFirsat") {
      duyuru("BİTİR ONU!", 5); $("duyuru").classList.add("fatal");
      zamanOlcek = .4; yavasSure = .9; sarsinti = .2; titret([60, 30, 60]);
      bip(70, 1, "sawtooth", .25);
      if (mod !== "ag" || e.i === benim) $("t-ozl").classList.add("bitir");
    }
    if (e.tur === "fatal") {
      $("t-ozl").classList.remove("bitir"); $("duyuru").classList.remove("fatal");
      koOdak = e.kurban; fatalBaslat(e);
    }
    if (e.tur === "mac") setTimeout(() => {
      const kazanan = KARAKTER[oyun ? oyun.d[e.kazanan].kim : secilen[e.kazanan]].ad;
      $("son-yazi").textContent = kazanan + (e.fatal ? " BİTİRDİ!" : " KAZANDI");
      $("t-ozl").classList.remove("bitir"); $("karart").classList.remove("acik");
      ekran("e-son");
    }, e.fatal ? 500 : 900);
    if (e.tur === "raund") { $("t-ozl").classList.remove("bitir"); $("duyuru").classList.remove("fatal"); }
  }
  if (oyun && oyun.bitis === 199 && oyun.mac < 0) duyuru("RAUND " + (oyun.raund + 1), 1.2);
}

function hudGuncelle() {
  const o = oyun;
  for (const i of [0, 1]) {
    const f = o.d[i];
    $("can" + i).style.width = (f.can / (f.maksCan || MAKS_CAN) * 100) + "%";
    $("en" + i).style.width = f.enerji + "%";
    $("en" + i + "w").classList.toggle("dolu", f.enerji >= 50);
    $("yz" + i).textContent = "★".repeat(f.raundGalibiyet);
  }
  $("sure").textContent = Math.ceil(o.sure / 60);
  $("t-ozl").classList.toggle("hazir", o.d[benim].enerji >= 50);
}

function kameraGuncelle(dt) {
  let ox = 0, ara = 4;
  if (oyun) {
    const a = (oyun.d[0].x - 500) / 100, b = (oyun.d[1].x - 500) / 100;
    ox = (a + b) / 2; ara = Math.abs(a - b);
  }
  const dikey = innerHeight > innerWidth;
  let uzak = Math.max(7.5, ara * 1.25 + 4.5) * (dikey ? 1.7 : 1);
  let bakY = 1.05;
  if (oyun && koOdak !== null) { ox = (oyun.d[koOdak].x - 500) / 100; uzak = 5.2 * (dikey ? 1.5 : 1); bakY = .7; }
  kamera.position.x += (ox - kamera.position.x) * Math.min(1, dt * 4);
  kamera.position.y = 1.6; kamera.position.z += (uzak - kamera.position.z) * Math.min(1, dt * 3);
  kamera.lookAt(kamera.position.x, bakY, 0);
  if (sarsinti > 0) {                                // ekran sarsıntısı
    kamera.position.x += (Math.random() - .5) * sarsinti; kamera.position.y += (Math.random() - .5) * sarsinti;
    sarsinti = Math.max(0, sarsinti - dt * .9);
  }
  if (PARAM.get("yakin")) {   // kalibrasyon: 1. karaktere yakın, hafif önden
    const x = oyun ? (oyun.d[0].x - 500) / 100 : 0;
    kamera.position.set(x + 1.2, 1.4, 3.2); kamera.lookAt(x, 1.1, 0);
  }
}

let sonCizim = 0;
function dongu(t) {
  requestAnimationFrame(dongu);
  sonCizim = performance.now();
  const gercekDt = Math.min(.1, (t - sonZaman) / 1000 || 0); sonZaman = t;
  kareIsle(gercekDt);
}
// test kancası: panel gizliyken tarayıcı çizimi durdurur; oyunu elle ilerletmek için
window.__ilerlet = (sn) => { for (let i = 0; i < Math.round(sn * 60); i++) kareIsle(1 / 60); };
function kareIsle(gercekDt) {
  if (yavasSure > 0) { yavasSure -= gercekDt; if (yavasSure <= 0) zamanOlcek = 1; }
  const dt = gercekDt * zamanOlcek;
  if (komboSure > 0) { komboSure -= gercekDt; if (komboSure <= 0) $("kombo") && ($("kombo").className = "kombo"); }
  if (oyun) {
    birikim += dt;
    let n = 0;
    while (!donmus && birikim >= 1 / 60 && n < 4) {
      if (!birKare()) { birikim = Math.min(birikim, 1 / 60); break; }
      birikim -= 1 / 60; n++;
    }
    for (const i of [0, 1]) gorsel[i] && oyun && gorsel[i].guncelle(oyun.d[i], dt);
    if (oyun) { mermiCiz(oyun); hudGuncelle(); }
  }
  if (duyuruSure > 0) { duyuruSure -= dt; if (duyuruSure <= 0) $("duyuru").textContent = ""; }
  efektGuncelle(dt); fatalGuncelle(dt); kameraGuncelle(dt);
  ciz.render(sahne, kamera);
}

// ------------------------------------------------------------------ başlat
sesYukle();
await modelleriYukle();
$("yukleniyor").innerHTML = "Telefonda yan çevirerek oyna.<br>Klavye: A/D yürü, W zıpla, S çömel · J yumruk, K tekme, L blok, U tut-fırlat, I özel" +
  "<br>Kombo: Yumruk, Yumruk, Tekme · Çömelip tekme yere serer · Havada tekme";
requestAnimationFrame(dongu);
// sekme/uygulama arka plandayken requestAnimationFrame durur; ağ oyununda karşı taraf kilitlenmesin diye simülasyonu yürüt
setInterval(() => {
  if (!oyun || mod !== "ag" || performance.now() - sonCizim < 400) return;   // çizim döngüsü durduysa
  birikim += 0.25; let n = 0;
  while (birikim >= 1 / 60 && n < 30) { if (!birKare()) break; birikim -= 1 / 60; n++; }
  birikim = Math.min(birikim, 0.5);
}, 250);
// test kipi: ?poz=yumruk&kare=6  -> iki karakteri o pozda dondurur
if (PARAM.get("poz")) {
  oyunBaslat(PARAM.get("k1") || "ozgur", PARAM.get("k2") || "cagatay");
  const p = PARAM.get("poz"), k = +(PARAM.get("kare") || 8);
  donmus = true; $("duyuru").textContent = "";
  oyun.d[0].durum = p; oyun.d[0].kare = k; oyun.d[1].durum = PARAM.get("poz2") || p; oyun.d[1].kare = k;
}
window.__oyun = () => oyun;
window.__gorsel = () => gorsel;
window.__KLIP = KLIP; window.__THREE = THREE;
