// Panel hesapları: özet kartları, ürün listesi, ürün detayı

function satirHesapla(bu, rakipler, esik) {
  rakipler.sort((a, b) => a.fiyat - b.fiyat);
  const enUcuz = rakipler[0] || null;
  let durum = 'eslesme_yok', fark = null, yuzde = null;
  if (enUcuz) {
    fark = Math.round((bu.fiyat - enUcuz.fiyat) * 100) / 100; // + ise rakip ucuz
    yuzde = bu.fiyat ? Math.round((fark / bu.fiyat) * 1000) / 10 : 0;
    if (fark > 0) durum = yuzde > esik ? 'rakip_ucuz' : 'yakin';
    else if (fark === 0) durum = 'esit';
    else durum = 'biz_ucuz';
  }
  return { id: bu.id, ad: bu.ad, link: bu.link, fiyat: bu.fiyat, enUcuz, firmaSayisi: rakipler.length, fark, yuzde, durum, oneriSayisi: 0 };
}

export function ozetHesapla({ firmalar, urunler, eslesmeler, ayar }) {
  const biz = firmalar.find((f) => f.bizim);
  const firmaAd = new Map(firmalar.map((f) => [f.id, f.ad]));
  const urun = new Map(urunler.map((u) => [u.id, u]));
  const bizimEslesme = new Map();
  for (const e of eslesmeler) {
    if (!bizimEslesme.has(e.bizim_id)) bizimEslesme.set(e.bizim_id, []);
    bizimEslesme.get(e.bizim_id).push(e);
  }
  const bizimUrunler = biz ? urunler.filter((u) => u.firma_id === biz.id) : [];
  const satirlar = bizimUrunler.map((bu) => {
    const rakipler = (bizimEslesme.get(bu.id) || [])
      .map((e) => { const r = urun.get(e.rakip_id); return r ? { fiyat: r.fiyat, firma: firmaAd.get(e.firma_id) || '', firmaId: e.firma_id } : null; })
      .filter(Boolean);
    // Firma firma fiyatlar (karşılaştırma ekranı için): firmaId -> fiyat
    const ff = {};
    for (const r of rakipler) if (ff[r.firmaId] == null || r.fiyat < ff[r.firmaId]) ff[r.firmaId] = r.fiyat;
    return { ...satirHesapla(bu, rakipler, ayar.yakinEsigiYuzde), ff };
  });
  // Firma özeti: her rakiple kaç ortak ürün, kaçında onlar / biz ucuz
  const firmaOzet = firmalar.filter((f) => !f.bizim).map((f) => {
    let ortak = 0, onlarUcuz = 0, bizUcuz = 0, toplamFark = 0;
    for (const s of satirlar) {
      const rf = s.ff[f.id];
      if (rf == null) continue;
      ortak++;
      if (rf < s.fiyat) onlarUcuz++; else if (rf > s.fiyat) bizUcuz++;
      toplamFark += s.fiyat - rf;
    }
    return { id: f.id, ad: f.ad, ortak, onlarUcuz, bizUcuz, ortFark: ortak ? Math.round((toplamFark / ortak) * 100) / 100 : 0 };
  }).filter((x) => x.ortak).sort((a, b) => b.ortak - a.ortak);
  const say = (d) => satirlar.filter((s) => s.durum === d).length;
  const rakipFirmalar = firmalar.filter((f) => !f.bizim);
  const sira = { rakip_ucuz: 0, yakin: 1, esit: 2, biz_ucuz: 3, eslesme_yok: 4 };
  return {
    sonTarama: firmalar.map((f) => f.sonTarama).filter(Boolean).sort().pop() || null,
    sayilar: {
      urun: bizimUrunler.length,
      eslesen: satirlar.filter((s) => s.enUcuz).length,
      firma: rakipFirmalar.length,
      bagliFirma: rakipFirmalar.filter((f) => f.durum === 'bagli').length,
      rakipUcuz: say('rakip_ucuz'),
      yakin: say('yakin'),
      bizUcuz: say('biz_ucuz') + say('esit'),
      oneri: 0
    },
    firmaOzet,
    dikkat: satirlar.filter((s) => s.durum === 'rakip_ucuz' || s.durum === 'yakin').sort((a, b) => b.yuzde - a.yuzde).slice(0, 6),
    urunler: satirlar.sort((a, b) => sira[a.durum] - sira[b.durum] || (b.yuzde || 0) - (a.yuzde || 0))
  };
}

export function urunDetayHesapla({ bu, eslesmeler, firmalar, gecmis, ayar }) {
  const firmaAd = new Map(firmalar.map((f) => [f.id, f.ad]));
  const fiyatlar = eslesmeler.map((r) => ({
    eslesmeId: r.eslesme_id, durum: r.durum, skor: r.skor, kaynak: r.kaynak,
    firma: firmaAd.get(r.firma_id) || '', firmaId: r.firma_id, rakipUrunId: r.id, rakipAd: r.ad, link: r.link,
    fiyat: r.fiyat, aktif: !!r.aktif, oncekiFiyat: r.onceki_fiyat, sonDegisim: r.son_degisim
  })).sort((a, b) => a.fiyat - b.fiyat);
  const aktifler = fiyatlar.filter((f) => f.aktif);
  const satir = satirHesapla(bu, aktifler.map((f) => ({ fiyat: f.fiyat, firma: f.firma, firmaId: f.firmaId })), ayar.yakinEsigiYuzde);
  const onayli = aktifler.map((f) => f.fiyat);
  const hepsi = [...onayli, bu.fiyat].sort((a, b) => a - b);
  return {
    urun: satir,
    fiyatlar,
    konum: {
      sira: hepsi.indexOf(bu.fiyat) + 1,
      toplam: hepsi.length,
      enDusuk: hepsi[0],
      enYuksek: hepsi[hepsi.length - 1],
      ortalama: onayli.length ? Math.round(onayli.reduce((a, b) => a + b, 0) / onayli.length) : null
    },
    gecmis
  };
}
