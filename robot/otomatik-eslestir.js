// Bizim ürünleri rakip ürünlerle SORMADAN eşleştirir.
// Kural: emin değilse eşleştirmez (yanlış karşılaştırma göstermektense hiç göstermemek daha iyi).
const isim = require('./eslestir');
const gorsel = require('./gorsel');

// Eşleştirme kuralları değişince sürüm artar; robot eski otomatik eşleşmeleri silip yeniden kurar
const SURUM = 2;

// Kurallar (500 üründe en fazla 2-3 hata hedefi; emin değilse eşleştirmez):
//  - Yaş aralığı, adet (3'lü/5'li) ya da ölçü (100x120) farklıysa asla eşleşmez
//  - Desen/model kelimeleri ("hello cute bear", "dinozorlar dünyası") büyük ölçüde aynı olmalı
//  - Fotoğraf da benzemeli (aynı kategorideki farklı ürünler bile ~0.90 benzer çıkar, bu yüzden tek başına yetmez)
const ESIK = { onEleme: 0.2, fark: 0.03 };

function puanla(b, r, izB, izR) {
  if (isim.catisma(b.ad, r.ad)) return null;
  const ad = isim.benzerlik(b.ad, r.ad);
  const ayirt = isim.ayirtBenzerlik(b.ad, r.ad);
  const foto = gorsel.benzerlik(izB, izR);
  let kabul = false;
  if (ayirt == null) kabul = foto != null && foto >= 0.95 && ad >= 0.8;        // ikisinde de desen adı yok
  else if (ayirt >= 0.75 && (foto == null || foto >= 0.8)) kabul = true;        // desen adı aynı, fotoğraf çelişmiyor
  else if (ayirt >= 0.5 && foto != null && foto >= 0.93) kabul = true;          // desen adı kısmen aynı, fotoğraf neredeyse aynı
  const toplam = (ayirt ?? 0) * 0.5 + (foto ?? 0.8) * 0.3 + ad * 0.2;
  return { kabul, toplam, ad: ayirt ?? ad, foto };
}

async function eslestir({ urunler, eslesmeler: tumEslesmeler, firmalar, surum }) {
  const sifirla = surum !== SURUM;
  // Kurallar değiştiyse eski otomatik eşleşmeler yok sayılır (elle yapılanlar ve 'Yanlış' denenler kalır)
  const eslesmeler = sifirla ? tumEslesmeler.filter((e) => e.kaynak !== 'otomatik') : tumEslesmeler;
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
      const uygun = rakipler.filter((r) => !red.has(b.id + '|' + r.id) && !isim.catisma(b.ad, r.ad) && isim.benzerlik(b.ad, r.ad) >= ESIK.onEleme);
      if (!uygun.length) continue;
      adaylar.push({ b, f, rakipler: uygun });
      for (const r of uygun) gerekenFoto.add(r.resim);
    }
  }
  if (!adaylar.length) return { yeni: [], sifirla, surum: SURUM };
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
  return { yeni, sifirla, surum: SURUM, izSayisi: izler.size };
}

module.exports = { eslestir, SURUM };
