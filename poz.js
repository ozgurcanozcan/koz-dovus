// KOZ Dövüş - kemik pozları (animasyon dosyası olmadan, koddan). Açılar modelin kendi eksenlerinde tanımlı:
// "on" = karakterin baktığı yön, "ust" = yukarı, "yan" = sağ/sol ekseni. İşaretler (S) kalibrasyonla bulundu.
import * as THREE from "three";

export const S = { kolAsagi: 1, kolIleri: 1, dirsek: 1, bacakIleri: 1, diz: 1, govdeOne: 1, govdeDon: 1 };

const ORTAK = ["Hips", "Spine", "Spine01", "Spine02", "neck", "Head",
  "LeftArm", "LeftForeArm", "RightArm", "RightForeArm", "LeftUpLeg", "LeftLeg", "RightUpLeg", "RightLeg"];

export function iskeletHazirla(model, onDerece = 0) {
  model.updateMatrixWorld(true);
  const kokQ = new THREE.Quaternion(); model.getWorldQuaternion(kokQ); const kokInv = kokQ.clone().invert();
  const kemik = {};
  model.traverse((o) => { if (o.isBone) kemik[o.name] = o; });
  const veri = {};
  for (const ad of ORTAK) {
    const b = kemik[ad]; if (!b) continue;
    const pq = new THREE.Quaternion(); b.parent.getWorldQuaternion(pq); pq.premultiply(kokInv);
    veri[ad] = { b, dinlen: b.quaternion.clone(), ebeveyn: pq, ebeveynInv: pq.clone().invert(), simdi: new THREE.Quaternion() };
  }
  // ön yön: Tripo+Meshy modelleri +x'e bakıyor (görsel kalibrasyonla bulundu; kemik konumları güvenilir değil)
  const on = new THREE.Vector3(Math.cos(onDerece * D), 0, Math.sin(onDerece * D));
  if (on.lengthSq() < 1e-8) on.set(0, 0, 1);
  on.normalize();
  const ust = new THREE.Vector3(0, 1, 0);
  const yan = new THREE.Vector3().crossVectors(ust, on).normalize();   // karakterin soluna doğru
  // kollar T duruşunda değilse (A duruşu) dinlenme yönünü yataya çeviren düzeltme: pozlar T'ye göre yazıldı
  const p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), h = new THREE.Vector3(), f = new THREE.Vector3();
  for (const [ust_, alt_] of [["LeftArm", "LeftForeArm"], ["RightArm", "RightForeArm"]]) {
    if (!kemik[ust_] || !kemik[alt_] || !veri[ust_]) continue;
    kemik[ust_].getWorldPosition(p1); kemik[alt_].getWorldPosition(p2);
    const d = p2.sub(p1).applyQuaternion(kokInv).normalize();
    const t = d.clone(); t.y = 0; t.normalize();
    veri[ust_].duzelt = new THREE.Quaternion().setFromUnitVectors(d, t);
  }
  return { veri, eksen: { on, ust, yan }, onAcisi: Math.atan2(on.z, on.x), govde: { y: 0, egim: 0 } };
}

const D = Math.PI / 180;
// sol kemikler için t=+1, sağ için -1 (ayna)
function kol(t, asagi, ileri, dirsek) {
  return [["ust", 0], ["on", -t * asagi * S.kolAsagi], ["yan", ileri * S.kolIleri]];
}
function poz(durum, k) {
  const p = {}; const ek = { y: 0, egim: 0 };
  const sal = Math.sin(k * 0.12);
  const ekle = (ad, eksen, aci) => { (p[ad] = p[ad] || []).push([eksen, aci]); };
  const guard = (sagIleri = 0, solIleri = 0) => {
    ekle("LeftArm", "on", -70 * S.kolAsagi); ekle("LeftArm", "yan", (35 + solIleri) * S.kolIleri);
    ekle("RightArm", "on", 70 * S.kolAsagi); ekle("RightArm", "yan", (35 + sagIleri) * S.kolIleri);
    ekle("LeftForeArm", "ust", 115 * S.dirsek); ekle("RightForeArm", "ust", -115 * S.dirsek);
  };
  const dizBuk = (a) => {
    ekle("LeftUpLeg", "yan", a * S.bacakIleri); ekle("RightUpLeg", "yan", a * S.bacakIleri);
    ekle("LeftLeg", "yan", -a * 1.6 * S.diz); ekle("RightLeg", "yan", -a * 1.6 * S.diz);
  };
  switch (durum) {
    case "dur": case "blok-": default:
      guard(); dizBuk(12 + sal * 2); ekle("Spine01", "yan", 8 * S.govdeOne);
      break;
    case "ileri": case "geri": {
      guard(); const a = Math.sin(k * 0.35) * 22 * (durum === "geri" ? -1 : 1);
      ekle("LeftUpLeg", "yan", (12 + a) * S.bacakIleri); ekle("RightUpLeg", "yan", (12 - a) * S.bacakIleri);
      ekle("LeftLeg", "yan", -(18 + Math.max(0, -a)) * S.diz); ekle("RightLeg", "yan", -(18 + Math.max(0, a)) * S.diz);
      ekle("Spine01", "yan", 10 * S.govdeOne);
      break;
    }
    case "zipla":
      guard(); dizBuk(40); break;
    case "yumruk": {
      const u = k < 5 ? k / 5 : k < 9 ? 1 : Math.max(0, 1 - (k - 9) / 10);
      guard(65 * u, 0);
      ekle("RightForeArm", "ust", 100 * u * S.dirsek);           // dirseği aç
      ekle("Spine01", "ust", -22 * u * S.govdeDon); ekle("Spine01", "yan", 12 * S.govdeOne);
      dizBuk(14);
      break;
    }
    case "tekme": {
      const u = k < 8 ? k / 8 : k < 12 ? 1 : Math.max(0, 1 - (k - 12) / 16);
      guard();
      ekle("RightUpLeg", "yan", 85 * u * S.bacakIleri); ekle("RightLeg", "yan", -10 * (1 - u) * S.diz);
      ekle("LeftLeg", "yan", -15 * S.diz); ekle("Spine01", "yan", -18 * u * S.govdeOne);
      break;
    }
    case "blok":
      ekle("LeftArm", "on", -45 * S.kolAsagi); ekle("LeftArm", "yan", 70 * S.kolIleri);
      ekle("RightArm", "on", 45 * S.kolAsagi); ekle("RightArm", "yan", 70 * S.kolIleri);
      ekle("LeftForeArm", "ust", 145 * S.dirsek); ekle("RightForeArm", "ust", -145 * S.dirsek);
      dizBuk(20); ekle("Spine01", "yan", 14 * S.govdeOne);
      break;
    case "darbe": {
      const u = Math.max(0, 1 - k / 18);
      guard(); dizBuk(16); ekle("Spine01", "yan", -28 * u * S.govdeOne); ekle("Head", "yan", -20 * u * S.govdeOne);
      break;
    }
    case "yere": case "nakavt":
      ekle("LeftArm", "on", -20 * S.kolAsagi); ekle("RightArm", "on", 20 * S.kolAsagi);
      ek.egim = Math.min(1, k / 14); ek.y = 0;
      if (durum === "yere" && k > 40) ek.egim = Math.max(0, 1 - (k - 40) / 14);
      break;
    case "ozel": {
      const u = Math.min(1, k / 12);
      ekle("LeftArm", "on", 20 * u * S.kolAsagi); ekle("RightArm", "on", -20 * u * S.kolAsagi);
      ekle("LeftArm", "yan", 40 * u * S.kolIleri); ekle("RightArm", "yan", 40 * u * S.kolIleri);
      ekle("Spine01", "yan", -15 * u * S.govdeOne); dizBuk(25 * u);
      break;
    }
    case "zafer":
      ekle("RightArm", "on", -75 * S.kolAsagi); ekle("LeftArm", "on", -70 * S.kolAsagi);
      ekle("LeftForeArm", "ust", 30 * S.dirsek); ekle("RightForeArm", "ust", -150 * S.dirsek);
      ekle("Spine01", "yan", -6 * S.govdeOne);
      break;
  }
  return { p, ek };
}

const _q = new THREE.Quaternion(), _d = new THREE.Quaternion(), _hedef = new THREE.Quaternion();
export function pozUygula(isk, durum, kare, dt, ic) {
  const { p: p0, ek } = poz(durum, kare);
  const p = window.__ekPoz || p0;          // kalibrasyon için: konsoldan elle poz
  const hiz = 1 - Math.exp(-dt * 22);
  for (const [ad, v] of Object.entries(isk.veri)) {
    if (v.duzelt) _hedef.copy(v.duzelt); else _hedef.identity();
    for (const [eksen, aci] of p[ad] || []) {
      _d.setFromAxisAngle(isk.eksen[eksen], aci * D);
      _hedef.premultiply(_d);
    }
    v.simdi.slerp(_hedef, hiz);
    // model uzayındaki dönüşü ebeveynin dinlenme uzayına taşı
    _q.copy(v.ebeveynInv).multiply(v.simdi).multiply(v.ebeveyn).multiply(v.dinlen);
    v.b.quaternion.copy(_q);
  }
  // yere düşme: tüm gövdeyi arkaya yatır
  isk.govde.egim += (ek.egim - isk.govde.egim) * hiz;
  ic.rotation.z = isk.govde.egim * 1.45;     // ic +x'e bakıyor; z ekseni etrafında geriye yatar
  ic.position.y = isk.govde.egim * 0.12;
  ic.position.x = -isk.govde.egim * 0.55;
}
