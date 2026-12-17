// Bizim ürünleri rakip ürünlerle SORMADAN eşleştirir.
// Kural: emin değilse eşleştirmez (yanlış karşılaştırma göstermektense hiç göstermemek daha iyi).
const isim = require('./eslestir');
const gorsel = require('./gorsel');

// Eşleştirme kuralları değişince sürüm artar; robot eski otomatik eşleşmeleri silip yeniden kurar
const SURUM = 5;

// Önce FOTOĞRAF, sonra isim/yaş/tür kontrolü (500 üründe en fazla 2-3 hata hedefi; emin değilse eşleştirmez).
//  1) Bizim her ürünün fotoğrafı, rakibin TÜM ürün fotoğraflarıyla karşılaştırılır (DINOv2).
//     Aynı ürün (aynı fotoğraf ya da aynı modelin başka renk çekimi) ~0.85-1.0; farklı desen ~0.65-0.80 çıkıyor.
//  2) En benzer fotoğraf seçilir; yaş aralığı, adet, ölçü ya da ürün türü (takım/elbise/tulum…) farklıysa elenir.
//  3) Fotoğraf neredeyse aynıysa isim farklı yazılsa bile kabul; benzerse desen adı da tutmalı.
//  4) En iyi iki aday birbirine çok yakınsa (hangisi olduğu belli değilse) eşleştirmez.
const ESIK = { ayniFoto: 0.92, benzerFoto: 0.84, fark: 0.025 };

function puanla(b, r, foto) {
  if (foto == null) return null;
  if (isim.catisma(b.ad, r.ad)) return null;
  // Toptancılar arasında aynı ürünün fiyatı en fazla ~%40 oynar; çok farklıysa fotoğraf birebir aynı olmalı
  if (b.fiyat && r.fiyat && Math.max(b.fiyat, r.fiyat) / Math.min(b.fiyat, r.fiyat) > 1.4 && foto < 0.95) return null;
  const ad = isim.benzerlik(b.ad, r.ad);
  const ayirt = isim.ayirtBenzerlik(b.ad, r.ad);
  let kabul = false;
  if (foto >= 0.97) kabul = true;                                                    // birebir aynı fotoğraf
  else if (ayirt == null) kabul = foto >= 0.93;                                      // isimde desen adı yok: fotoğraf çok benzemeli
  else if (foto >= ESIK.benzerFoto) kabul = ayirt >= 0.75;                            // aynı kesim farklı desen çok olur (ayıcıklı ≠ bear story): desen adı da aynı olmalı
  return { kabul, toplam: foto + (ayirt ?? 0) * 0.03, ad: ayirt ?? ad, foto };
}

async function eslestir({ urunler, eslesmeler: tumEslesmeler, firmalar, surum }) {
  const sifirla = surum !== SURUM;
  // Kurallar değiştiyse eski otomatik eşleşmeler yok sayılır (elle yapılanlar ve 'Yanlış' denenler kalır)
  const eslesmeler = sifirla ? tumEslesmeler.filter((e) => e.kaynak !== 'otomatik') : tumEslesmeler;
  const biz = firmalar.find((f) => f.bizim);
  const bizimler = urunler.filter((u) => u.firmaId === biz.id && u.resim);
  const rakipFirmalar = firmalar.filter((f) => !f.bizim);
  const onayli = new Set(eslesmeler.filter((e) => e.durum === 'onayli').map((e) => e.bizimId + '|' + e.firmaId));
  const kullanilanRakip = new Set(eslesmeler.filter((e) => e.durum === 'onayli').map((e) => e.rakipId));
  const red = new Set(eslesmeler.filter((e) => e.durum === 'red').map((e) => e.bizimId + '|' + e.rakipId));

  const rakipUrunler = urunler.filter((u) => u.firmaId !== biz.id && u.resim && !kullanilanRakip.has(u.id));
  if (!bizimler.length || !rakipUrunler.length) return { yeni: [], sifirla, surum: SURUM };
  const izler = await gorsel.parmakIzleri([...bizimler, ...rakipUrunler].map((u) => u.resim));

  const secimler = [];
  for (const f of rakipFirmalar) {
    const rakipler = rakipUrunler.filter((u) => u.firmaId === f.id && izler.has(u.resim));
    if (!rakipler.length) continue;
    for (const b of bizimler) {
      if (onayli.has(b.id + '|' + f.id)) continue;
      const izB = izler.get(b.resim);
      if (!izB) continue;
      // Fotoğrafça en benzer 5 rakip ürün
      const yakin = rakipler
        .filter((r) => !red.has(b.id + '|' + r.id))
        .map((r) => ({ r, foto: gorsel.benzerlik(izB, izler.get(r.resim)) }))
        .sort((x, y) => y.foto - x.foto)
        .slice(0, 5);
      if (!yakin.length || yakin[0].foto < ESIK.benzerFoto) continue;
      const puanlar = yakin.map(({ r, foto }) => ({ r, p: puanla(b, r, foto) })).filter((x) => x.p && x.p.kabul).sort((x, y) => y.p.toplam - x.p.toplam);
      const [ilk, ikinci] = puanlar;
      if (!ilk) continue;
      if (ikinci && ilk.p.toplam - ikinci.p.toplam < ESIK.fark && ilk.p.foto < 0.96) continue; // iki aday çok yakın: emin değil
      secimler.push({ bizimId: b.id, rakipId: ilk.r.id, firmaId: f.id, skor: Math.round(ilk.p.foto * 1000) / 1000, bizimAd: b.ad, rakipAd: ilk.r.ad, firma: f.ad, ad: ilk.p.ad, foto: ilk.p.foto });
    }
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
