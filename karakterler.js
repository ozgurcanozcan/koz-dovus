// KOZ Dövüş - karakterler. Yeni karakter eklemek: modeller/<id>.glb + buraya bir satır.
// stat: hiz (yürüme), guc (% hasar), can, agirlik (% savrulma direnci)
// ses: kendi klon sesiyle söylenen replikler (sesler/<id>_<tur>.mp3, uret_sesler.py üretir)
export const KARAKTER = {
  ozgur: {
    ad: "ÖZGÜR", model: "modeller/ozgur.glb", renk: "#e8c9a0", sesId: "ozgur",
    stat: { hiz: 6, guc: 95, can: 950, agirlik: 95 },
    ozel: { ad: "Laf Sokma", tur: "mermi", yazi: "#@%!", cikis: 14, sure: 34, hiz: 10, hasar: 70, yavaslat: 120,
            aciklama: "Lafı yapıştırır; değerse rakip 2 sn yavaşlar." },
    ses: { giris: "Hadi bakalım yiğenim.", ozel: "Al sana laf!", zafer: "Otur yerine, otur." },
  },
  onat: {
    ad: "ONAT", model: "modeller/onat.glb", renk: "#2fa58f", sesId: "onat",
    stat: { hiz: 5, guc: 105, can: 1000, agirlik: 100 },
    ozel: { ad: "Çakmak Fırlatma", tur: "mermi", yazi: "ÇAKMAK", cikis: 12, sure: 30, hiz: 14, hasar: 95,
            aciklama: "Hızlı ve sert: çakmağı fırlatır." },
    ses: { giris: "Kanka, ben bunu yaşadım.", ozel: "Çakmağımı geri ver lan!", zafer: "Bu arada, ben kazandım." },
  },
  ozcan: {
    ad: "ÖZCAN", model: "modeller/ozcan.glb", renk: "#4a7bd9", sesId: "ozcan",
    stat: { hiz: 5, guc: 100, can: 1000, agirlik: 100 },
    ozel: { ad: "Teşhis", tur: "mermi", yazi: "TEŞHİS", cikis: 16, sure: 38, hiz: 8, hasar: 50, sersem: 70,
            aciklama: "Abartılı teşhis koyar; değerse rakip 1 sn'den fazla sersemler." },
    ses: { giris: "Selam penislerim.", ozel: "Teşhis: kronik salaklık!", zafer: "Taburcu oldun, geçmiş olsun." },
  },
  koca: {
    ad: "KOCA", model: "modeller/koca.glb", renk: "#e8e8e8", sesId: "koca",
    stat: { hiz: 4, guc: 115, can: 1150, agirlik: 125 },
    ozel: { ad: "Reels Atağı", tur: "mermi", yazi: "REELS", cikis: 14, sure: 34, hiz: 9, hasar: 55, yavaslat: 160,
            aciklama: "Telefondan reels açar; değerse rakip uyuşur, uzun süre yavaşlar." },
    ses: { giris: "Uykum geldi ama tamam, gel.", ozel: "Şu reelse bak, şuna bak!", zafer: "Hesabı ödedim, ben kaçtım." },
  },
  talat: {
    ad: "TALAT", model: "modeller/talat.glb", renk: "#f2f2f2", sesId: "talat",
    stat: { hiz: 6, guc: 95, can: 950, agirlik: 95 },
    ozel: { ad: "Dedikodu", tur: "mermi", yazi: "DEDİKODU", cikis: 10, sure: 28, hiz: 12, hasar: 60, sersem: 45,
            aciklama: "Zeynep'ten duyduğunu yapıştırır; rakip afallar." },
    ses: { giris: "Naber beyler?", ozel: "Zeynep'ten duydum!", zafer: "Hadi abi, ben uzuyorum." },
  },
  yagmur: {
    ad: "YAĞMUR", model: "modeller/yagmur.glb", renk: "#222", sesId: "yagmur",
    stat: { hiz: 6, guc: 100, can: 900, agirlik: 90 },
    ozel: { ad: "Ters Bakış", tur: "dalga", cikis: 12, sure: 36, hasar: 95,
            aciklama: "Tek cümle, tek bakış: yakındakini yere serer." },
    ses: { giris: "Siparişiniz?", ozel: "Sus.", zafer: "Afiyet olsun." },
  },
  ediz: {
    ad: "EDİZ", model: "modeller/ediz.glb", renk: "#c9a24a",
    stat: { hiz: 5, guc: 110, can: 1050, agirlik: 110 },
    ozel: { ad: "Hesap Geldi", tur: "mermi", yazi: "HESAP", cikis: 18, sure: 40, hiz: 6, hasar: 115,
            aciklama: "Hesabı getirir: yavaş ama çok acıtır." },
  },
  ezgi: {
    ad: "EZGİ", model: "modeller/ezgi.glb", renk: "#efe4d2",
    stat: { hiz: 6, guc: 95, can: 920, agirlik: 92 },
    ozel: { ad: "Yanlış Sipariş", tur: "mermi", yazi: "SİPARİŞ", cikis: 12, sure: 32, hiz: 11, hasar: 65, yavaslat: 90,
            aciklama: "Siparişi yanlış getirir; rakip şaşırır, yavaşlar." },
  },
  ozan: {
    ad: "OZAN", model: "modeller/ozan.glb", renk: "#1b1b1f",
    stat: { hiz: 5, guc: 110, can: 1050, agirlik: 115 },
    ozel: { ad: "Kürt Tokadı", tur: "tokat", cikis: 18, sure: 42, menzil: 125, hasar: 140,
            aciklama: "Yakına tek, ağır tokat: değerse rakip ekranın öbür ucuna savrulur." },
  },
  cagatay: {
    ad: "ÇAĞATAY", model: "modeller/cagatay.glb", renk: "#d9333f", sesId: "cagatay",
    stat: { hiz: 5, guc: 100, can: 1050, agirlik: 105 },
    ozel: { ad: "Titreşim", tur: "dalga", cikis: 16, sure: 44, hasar: 110,
            aciklama: "Yere vurur, titreşim dalgası yakındakini yere serer." },
    ses: { giris: "Titreşim benim işim abi.", ozel: "Rezonans!", zafer: "Tüpraş'ta böyle yapıyoruz." },
  },
};
