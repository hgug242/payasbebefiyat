// Bizim ürünleri rakip ürünlerle SORMADAN eşleştirir.
// Kural: emin değilse eşleştirmez (yanlış karşılaştırma göstermektense hiç göstermemek daha iyi).
const isim = require('./eslestir');
const gorsel = require('./gorsel');

// Eşikler: ilk gerçek taramadan sonra örneklere bakılarak ayarlanacak
const ESIK = {
  fotoKesin: 0.93,      // fotoğraf neredeyse aynı (aynı ürün fotoğrafı)
  fotoGuclu: 0.86,      // fotoğraf çok benzer ...
  isimFotoyla: 0.35,    // ... ve isim de biraz benziyorsa
  isimKesin: 0.8,       // isim çok benzer ...
  fotoIsimle: 0.75,     // ... ve fotoğraf çelişmiyorsa (fotoğraf yoksa yalnız isim)
  onEleme: 0.2,         // fotoğrafına hiç bakılmayacak kadar alakasız isimler
  fark: 0.03            // en iyi aday ikinciden bu kadar önde olmalı (kararsızlık olmasın)
};

function puanla(b, r, izB, izR) {
  if (isim.sayiCatismasi(b.ad, r.ad)) return null; // 0-3 ay ile 6-12 ay, 3'lü ile 5'li… asla
  const ad = isim.benzerlik(b.ad, r.ad);
  const foto = gorsel.benzerlik(izB, izR);
  let kabul = false;
  if (foto != null) {
    if (foto >= ESIK.fotoKesin && ad >= 0.15) kabul = true;
    else if (foto >= ESIK.fotoGuclu && ad >= ESIK.isimFotoyla) kabul = true;
    else if (ad >= ESIK.isimKesin && foto >= ESIK.fotoIsimle) kabul = true;
  } else if (ad >= ESIK.isimKesin + 0.05) {
    kabul = true;
  }
  const toplam = foto != null ? foto * 0.6 + ad * 0.4 : ad * 0.9;
  return { kabul, toplam, ad, foto };
}

async function eslestir({ urunler, eslesmeler, firmalar }) {
  const biz = firmalar.find((f) => f.bizim);
  const bizimler = urunler.filter((u) => u.firmaId === biz.id);
  const rakipFirmalar = firmalar.filter((f) => !f.bizim);
  const onayli = new Set(eslesmeler.filter((e) => e.durum === 'onayli').map((e) => e.bizimId + '|' + e.firmaId));
  const kullanilanRakip = new Set(eslesmeler.filter((e) => e.durum === 'onayli').map((e) => e.rakipId));
  const red = new Set(eslesmeler.filter((e) => e.durum === 'red').map((e) => e.bizimId + '|' + e.rakipId));

  // Fotoğrafına bakılacak ürünleri seç: bizimkiler + ismen biraz benzeyen rakip ürünleri
  const adaylar = []; // { b, f, rakipler: [r...] }
  const gerekenFoto = new Set(bizimler.map((b) => b.resim));
  for (const f of rakipFirmalar) {
    const rakipler = urunler.filter((u) => u.firmaId === f.id && !kullanilanRakip.has(u.id));
    if (!rakipler.length) continue;
    for (const b of bizimler) {
      if (onayli.has(b.id + '|' + f.id)) continue;
      const uygun = rakipler.filter((r) => !red.has(b.id + '|' + r.id) && !isim.sayiCatismasi(b.ad, r.ad) && isim.benzerlik(b.ad, r.ad) >= ESIK.onEleme);
      if (!uygun.length) continue;
      adaylar.push({ b, f, rakipler: uygun });
      for (const r of uygun) gerekenFoto.add(r.resim);
    }
  }
  if (!adaylar.length) return { yeni: [], ornek: [] };
  const izler = await gorsel.parmakIzleri([...gerekenFoto]);

  // Her bizim ürün için her firmada en iyi aday
  const secimler = [];
  for (const { b, f, rakipler } of adaylar) {
    const puanlar = rakipler
      .map((r) => ({ r, p: puanla(b, r, izler.get(b.resim), izler.get(r.resim)) }))
      .filter((x) => x.p)
      .sort((x, y) => y.p.toplam - x.p.toplam);
    const [ilk, ikinci] = puanlar;
    if (!ilk || !ilk.p.kabul) continue;
    if (ikinci && ilk.p.toplam - ikinci.p.toplam < ESIK.fark && ikinci.p.kabul) continue; // iki aday da çok yakın: emin değil
    secimler.push({ bizimId: b.id, rakipId: ilk.r.id, firmaId: f.id, skor: Math.round(ilk.p.toplam * 1000) / 1000, bizimAd: b.ad, rakipAd: ilk.r.ad, firma: f.ad, ad: ilk.p.ad, foto: ilk.p.foto });
  }

  // Bir rakip ürünü yalnız bir bizim ürünle eşleşebilir: en yüksek puanlı kalır
  secimler.sort((a, b) => b.skor - a.skor);
  const alinan = new Set();
  const yeni = [];
  for (const s of secimler) {
    if (alinan.has(s.rakipId)) continue;
    alinan.add(s.rakipId);
    yeni.push(s);
  }
  return { yeni, izSayisi: izler.size };
}

module.exports = { eslestir, ESIK };
