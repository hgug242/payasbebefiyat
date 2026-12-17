// payasbebefiyat (bulut) — panel arayüzü (framework yok, düz JavaScript)
(function () {
  'use strict';

  // ---------- Yardımcılar ----------
  const $ = (s, k = document) => k.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TL = (n) => (n == null ? '—' : Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' ₺');
  const zaman = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso), simdi = new Date();
    const saat = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const gun = Math.floor((new Date(simdi.toDateString()) - new Date(d.toDateString())) / 864e5);
    if (gun === 0) return 'bugün ' + saat;
    if (gun === 1) return 'dün ' + saat;
    if (gun < 7) return gun + ' gün önce';
    return d.toLocaleDateString('tr-TR');
  };
  async function api(yol, secenek = {}) {
    const r = await fetch('/api' + yol, {
      method: secenek.method || 'GET',
      headers: secenek.body ? { 'Content-Type': 'application/json' } : undefined,
      body: secenek.body ? JSON.stringify(secenek.body) : undefined
    });
    const veri = await r.json().catch(() => ({}));
    if (r.status === 401 && veri.giris) { location.replace('/giris.html'); throw new Error('Giriş gerekli'); }
    if (!r.ok) throw new Error(veri.mesaj || 'İşlem başarısız');
    return veri;
  }
  const depo = {
    al(k, v) { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } },
    yaz(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  const IKON = {
    genel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    firma: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 21V8l9-5 9 5v13"/><path d="M9 21v-6h6v6"/></svg>',
    zil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
    ayar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
  };

  const DURUM = {
    rakip_ucuz: ['Rakip ucuz', 'kirmizi'],
    yakin: ['Çok yakın', 'turuncu'],
    esit: ['Eşit', 'gri'],
    biz_ucuz: ['Biz ucuzuz', 'yesil'],
    eslesme_yok: ['Eşleşme yok', 'gri']
  };
  const FIRMA_DURUM = {
    bagli: ['Bağlı', 'yesil'],
    dustu: ['Oturum düştü', 'turuncu'],
    hata: ['Sorun var', 'kirmizi'],
    sirada: ['Giriş yapılıyor', 'gri'],
    bekliyor: ['Giriş bekliyor', 'gri']
  };

  const durum = { okunmamis: 0, ozet: null, filtre: 'hepsi', arama: '', gosterilen: 50, ayarlar: {}, firma: '' };

  // ---------- Menü ----------
  function menuCiz(aktif) {
    const ogeler = [
      ['#/', 'genel', 'Genel Bakış', 'Panel'],
      ['#/firmalar', 'firma', 'Rakip Firmalar', 'Firmalar'],
      ['#/bildirimler', 'zil', 'Bildirimler', 'Bildirim'],
      ['#/ayarlar', 'ayar', 'Ayarlar', 'Ayarlar']
    ];
    const ek = (anahtar, mobil) => {
      if (anahtar === 'zil' && durum.okunmamis) return `<span class="rozet">${durum.okunmamis > 99 ? '99+' : durum.okunmamis}</span>`;
      if (anahtar === 'firma' && !mobil && durum.ozet) return `<span class="say">${durum.ozet.sayilar.firma}</span>`;
      return '';
    };
    $('#menu').innerHTML = ogeler.map(([h, i, ad]) =>
      `<a href="${h}" class="${aktif === i ? 'aktif' : ''}">${IKON[i]}${ad}${ek(i)}</a>`).join('');
    $('#alt-menu').innerHTML = ogeler.map(([h, i, , kisa]) =>
      `<a href="${h}" class="${aktif === i ? 'aktif' : ''}">${IKON[i]}${kisa}${ek(i, true)}</a>`).join('');
  }

  function selam() {
    const s = new Date().getHours();
    const ad = durum.ayarlar.selamAdi || 'Gökhan Bey';
    return (s < 12 ? 'Günaydın' : s < 18 ? 'İyi günler' : 'İyi akşamlar') + ' ' + ad;
  }

  function ustBaslik(etiket, baslik) {
    return `<div class="ust">
      <div><div class="etiket">${esc(etiket)}</div><h1>${esc(baslik)}</h1></div>
      <div class="ust-arac">
        <button class="btn yenile-btn" type="button" data-yenile aria-label="Sayfayı yenile" title="Yenile"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg><span class="yenile-yazi">Yenile</span></button>
        <button class="btn koyu tara-btn" type="button" data-tara-hepsi>${taramaDurum.calisiyor ? '<span class="yukleniyor"></span> Taranıyor…' : 'Şimdi tara'}</button>
        <a class="zil" href="#/bildirimler" aria-label="Bildirimler, ${durum.okunmamis} yeni">${IKON.zil}${durum.okunmamis ? `<span class="nokta">${durum.okunmamis > 99 ? '99+' : durum.okunmamis}</span>` : ''}</a>
      </div>
    </div>`;
  }

  // ---------- Genel Bakış ----------
  async function genelBakis() {
    const o = await api('/ozet');
    durum.ozet = o;
    menuCiz('genel');
    const tarih = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
    $('#son-tarama').textContent = o.sonTarama ? 'Son tarama: ' + zaman(o.sonTarama) : 'Henüz tarama yok';
    const s = o.sayilar;
    let hero;
    if (!s.urun) {
      hero = `<p>Önce kendi ürünlerimiz çekilmeli. Rakip Firmalar ekranından <em>Payas Bebe</em> kartında “Tara” deyin ya da Ayarlar'dan fiyat listesini yapıştırın.</p>`;
    } else if (s.rakipUcuz + s.yakin) {
      const ilk = o.dikkat[0];
      hero = `<p>${s.rakipUcuz + s.yakin} üründe rakipler sizden ucuz satıyor.${ilk ? ` En büyük fark: ${esc(ilk.enUcuz.firma)}, <em>${TL(ilk.fark)}</em>.` : ''}</p>`;
    } else if (s.eslesen) {
      hero = `<p>Eşleşen ${s.eslesen} ürünün hepsinde fiyatınız rakiplerle aynı ya da daha iyi.</p>`;
    } else {
      hero = `<p>Rakip fiyatları henüz yok. Rakip Firmalar ekranından firmalara giriş yapın.</p>`;
    }
    $('#sayfa').innerHTML = `
      ${ustBaslik(tarih + (o.sonTarama ? ' · son tarama ' + zaman(o.sonTarama) : ''), selam())}
      <section class="hero">
        <div class="ic"><span class="ust-yazi">BUGÜNÜN ÖZETİ</span>${hero}</div>
        ${s.rakipUcuz + s.yakin ? '<a class="btn beyaz" href="#dikkat" data-filtre="ucuz">Hemen incele →</a>' : !s.bagliFirma ? '<a class="btn beyaz" href="#/firmalar">Firmalara giriş yap →</a>' : ''}
      </section>
      <section class="sayilar" aria-label="Özet">
        <div class="kart sayi"><span>Takip edilen ürün</span><b>${s.urun.toLocaleString('tr-TR')}</b></div>
        <div class="kart sayi"><span>Bağlı firma</span><b>${s.bagliFirma}<small style="font-size:16px;color:var(--soluk)"> / ${s.firma}</small></b></div>
        <div class="kart sayi kirmizi"><span>Rakip daha ucuz</span><b>${s.rakipUcuz + s.yakin}</b></div>
        <div class="kart sayi yesil"><span>Biz daha ucuzuz</span><b>${s.bizUcuz}</b></div>
      </section>
      <section class="kart son-bildirim" id="son-bildirim" aria-label="Son bildirimler"></section>
      ${o.dikkat.length ? `<section id="dikkat" style="display:flex;flex-direction:column;gap:12px">
        <h2>Dikkat isteyenler</h2>
        <div class="dikkat">${o.dikkat.map(dikkatKarti).join('')}</div>
      </section>` : ''}
      ${s.oneri ? `<div class="uyari-kutu bilgi">${s.oneri} eşleşme onayınızı bekliyor. Ürün detayında “Aynı ürün” ya da “Değil” deyin.</div>` : ''}
      <section class="kart" style="overflow:hidden" id="liste">
        <div class="liste-bas">
          <h2>Fiyat karşılaştırma</h2>
          <label class="gizli" for="ara">Ürün ara</label>
          <input class="ara" id="ara" type="search" placeholder="Ürün ara…" value="${esc(durum.arama)}">
          <div class="sekme" role="group" aria-label="Filtre">
            ${[['hepsi', 'Tümü'], ['ucuz', 'Rakip ucuz'], ['biz', 'Biz ucuzuz']]
              .map(([k, a]) => `<button type="button" data-filtre="${k}" class="${durum.filtre === k ? 'secili' : ''}">${a}</button>`).join('')}
          </div>
        </div>
        <div class="firma-sekme" id="firma-sekme" role="group" aria-label="Firma seç"></div>
        <div id="firma-ozet"></div>
        <div id="satirlar"></div>
      </section>`;
    firmaSekmeleriCiz();
    satirlariCiz();
    sonBildirimleriCiz();
    $('#ara').addEventListener('input', (e) => { durum.arama = e.target.value; durum.gosterilen = 50; satirlariCiz(); });
    $('#sayfa').querySelectorAll('[data-filtre]').forEach((b) => b.addEventListener('click', () => {
      durum.filtre = b.dataset.filtre; durum.gosterilen = 50;
      $('#sayfa').querySelectorAll('.sekme button').forEach((x) => x.classList.toggle('secili', x.dataset.filtre === durum.filtre));
      satirlariCiz();
      if (b.tagName === 'A') { $('#liste').scrollIntoView({ behavior: 'smooth' }); }
    }));
  }

  // Genel bakışta, sayfanın içinde duran "Yeni bildirimler" kutusu
  function bildirimSatiri(x) {
    const hedef = x.bizimUrunId ? `#/urun/${x.bizimUrunId}` : x.tur === 'oturum' || x.tur === 'baglandi' ? '#/firmalar' : '#/bildirimler';
    return `<a class="bsatir ${x.seviye} ${x.okundu ? '' : 'yeni'}" href="${hedef}" data-okundu="${x.id}">
      <span class="nokta"></span>
      <span class="ic"><b>${esc(x.baslik)}</b><span>${esc(x.metin)}</span></span>
      <time>${zaman(x.tarih)}</time>
    </a>`;
  }
  function okunduBagla(kok) {
    kok.querySelectorAll('[data-okundu]').forEach((a) => a.addEventListener('click', () => {
      api('/bildirimler/okundu', { method: 'POST', body: { ids: [a.dataset.okundu] } }).then(sayaciGuncelle).catch(() => {});
    }));
  }
  async function sonBildirimleriCiz() {
    const kutu = $('#son-bildirim');
    if (!kutu) return;
    const b = await api('/bildirimler?okunmamis=1').catch(() => null);
    if (!b || !b.liste.length) { kutu.style.display = 'none'; return; }
    kutu.style.display = '';
    const onem = { kritik: 0, uyari: 1, bilgi: 2 };
    const liste = [...b.liste].sort((x, y) => onem[x.seviye] - onem[y.seviye] || (x.tarih < y.tarih ? 1 : -1)).slice(0, 4);
    kutu.innerHTML = `<div class="bas"><h2>Yeni bildirimler <span class="cip kirmizi" style="margin-left:6px">${b.okunmamis}</span></h2><a href="#/bildirimler" style="font-weight:600;font-size:13px">Tümünü gör</a></div>${liste.map(bildirimSatiri).join('')}`;
    okunduBagla(kutu);
  }

  function dikkatKarti(u) {
    const renk = u.durum === 'rakip_ucuz' ? 'kirmizi' : 'turuncu';
    return `<div class="kart dkart">
      <div class="ust-satir r-${renk}"><span>${esc(u.enUcuz.firma.toLocaleUpperCase('tr-TR'))}</span><span>%${Math.round(u.yuzde)}</span></div>
      <span class="ad">${esc(u.ad)}</span>
      <div class="fiyat"><b class="r-${renk}">${TL(u.enUcuz.fiyat)}</b><span class="r-soluk">bizde ${TL(u.fiyat)}</span></div>
      <a class="btn koyu" href="#/urun/${u.id}">Ürünü incele</a>
    </div>`;
  }

  // Firma firma karşılaştırma: üstte firma sekmeleri, seçilince yalnız o firmayla ortak ürünler
  function firmaSekmeleriCiz() {
    const o = durum.ozet, kutu = $('#firma-sekme');
    if (!kutu) return;
    const fo = o.firmaOzet || [];
    if (durum.firma && !fo.some((f) => f.id === durum.firma)) durum.firma = '';
    kutu.innerHTML = [`<button type="button" data-firma="" class="${!durum.firma ? 'secili' : ''}">Tüm firmalar <small>${o.sayilar.eslesen}</small></button>`,
      ...fo.map((f) => `<button type="button" data-firma="${f.id}" class="${durum.firma === f.id ? 'secili' : ''}">${esc(f.ad)} <small>${f.ortak}</small></button>`)].join('');
    kutu.querySelectorAll('[data-firma]').forEach((b) => b.addEventListener('click', () => {
      durum.firma = b.dataset.firma; durum.gosterilen = 50;
      try { localStorage.setItem('pbf-firma', durum.firma); } catch {}
      firmaSekmeleriCiz(); satirlariCiz();
    }));
    const f = fo.find((x) => x.id === durum.firma);
    $('#firma-ozet').innerHTML = f ? `<div class="firma-ozet">
        <div><span>Ortak ürün</span><b>${f.ortak}</b></div>
        <div class="r-kirmizi"><span>${esc(f.ad)} ucuz</span><b>${f.onlarUcuz}</b></div>
        <div class="r-yesil"><span>Biz ucuzuz</span><b>${f.bizUcuz}</b></div>
        <div><span>Ortalama fark</span><b class="${f.ortFark > 0 ? 'r-kirmizi' : f.ortFark < 0 ? 'r-yesil' : ''}">${f.ortFark > 0 ? 'Onlar ' + TL(f.ortFark) + ' ucuz' : f.ortFark < 0 ? 'Biz ' + TL(-f.ortFark) + ' ucuz' : 'Aynı'}</b></div>
      </div>` : '';
  }

  function satirlariCiz() {
    const o = durum.ozet;
    const q = durum.arama.toLocaleLowerCase('tr-TR').trim();
    const f = durum.filtre;
    const secili = (o.firmaOzet || []).find((x) => x.id === durum.firma);
    // Her satır seçili firmaya (ya da en ucuz rakibe) göre hesaplanır
    const hesap = (u) => {
      if (!secili) return { rFiyat: u.enUcuz ? u.enUcuz.fiyat : null, rFirma: u.enUcuz ? u.enUcuz.firma : '', fark: u.fark, yuzde: u.yuzde, durum: u.durum };
      const rf = u.ff ? u.ff[secili.id] : null;
      if (rf == null) return null;
      const fark = Math.round((u.fiyat - rf) * 100) / 100;
      const yuzde = u.fiyat ? Math.round((fark / u.fiyat) * 1000) / 10 : 0;
      const esik = durum.ayarlar.yakinEsigiYuzde ?? 3;
      return { rFiyat: rf, rFirma: secili.ad, fark, yuzde, durum: fark > 0 ? (yuzde > esik ? 'rakip_ucuz' : 'yakin') : fark === 0 ? 'esit' : 'biz_ucuz' };
    };
    // Rakipte karşılığı olmayan ürünler listede gösterilmez; yalnız aramada çıkar (elle eşleştirmek için)
    const liste = o.urunler.map((u) => ({ u, h: hesap(u) }))
      .filter(({ u, h }) => (q ? u.ad.toLocaleLowerCase('tr-TR').includes(q) && (!secili || h) : h && h.rFiyat != null))
      .filter(({ h }) => !h || f === 'hepsi' || (f === 'ucuz' && (h.durum === 'rakip_ucuz' || h.durum === 'yakin')) || (f === 'biz' && (h.durum === 'biz_ucuz' || h.durum === 'esit')))
      .sort((a, b) => Math.abs(b.h?.fark || 0) - Math.abs(a.h?.fark || 0)); // en büyük fiyat farkı en üstte
    if (!liste.length) {
      $('#satirlar').innerHTML = `<div class="bos">${q ? 'Aramaya uyan ürün yok.' : o.urunler.length ? 'Rakiplerde henüz aynı ürün bulunamadı. Robot her taramada fotoğraflara bakıp yeni eşleşmeleri ekliyor; bir ürünü kendiniz eşleştirmek isterseniz yukarıdan adını arayın.' : 'Henüz ürün yok.'}</div>`;
      return;
    }
    const gorunen = liste.slice(0, durum.gosterilen);
    $('#satirlar').innerHTML = `
      <div class="satir bas"><span>Ürün</span><span class="sag">Bizim fiyat</span><span>${secili ? esc(secili.ad) : 'En ucuz rakip'}</span><span class="sag">Fark</span><span>Durum</span></div>
      ${gorunen.map(({ u, h }) => {
        h = h || { rFiyat: null, rFirma: '', fark: null, yuzde: null, durum: 'eslesme_yok' };
        const [dAd, dRenk] = DURUM[h.durum];
        const farkRenk = h.fark > 0 ? (h.durum === 'rakip_ucuz' ? 'r-kirmizi' : 'r-turuncu') : h.fark < 0 ? 'r-yesil' : 'r-soluk';
        const farkMetin = h.fark == null ? '—' : h.fark > 0 ? '−' + TL(h.fark) : h.fark < 0 ? '+' + TL(-h.fark) : '0 ₺';
        const yuzdeMetin = h.yuzde ? ` <small class="${farkRenk}">%${Math.abs(h.yuzde)}</small>` : '';
        return `<a class="satir" href="#/urun/${u.id}">
          <span class="ad c-ad"><b>${esc(u.ad)}</b><small>${u.firmaSayisi ? u.firmaSayisi + ' firmada var' : 'Rakiplerde bulunamadı'}</small></span>
          <span class="sag kalin c-biz">${TL(u.fiyat)}</span>
          <span class="c-rakip">${h.rFiyat != null ? `<b class="${h.fark > 0 ? farkRenk : ''}">${TL(h.rFiyat)}</b><br><span class="alt">${esc(h.rFirma)}</span>` : '<span class="r-soluk">—</span>'}</span>
          <span class="c-alt">Bizde ${TL(u.fiyat)}${h.rFiyat != null ? ' · ' + esc(h.rFirma) + ' ' + TL(h.rFiyat) : ''}</span>
          <span class="sag kalin c-fark ${farkRenk}">${farkMetin}${yuzdeMetin}</span>
          <span class="c-durum"><span class="cip ${dRenk}">${dAd}</span></span>
        </a>`;
      }).join('')}
      ${liste.length > gorunen.length ? `<div class="daha"><button class="btn" type="button" id="daha">${liste.length - gorunen.length} ürün daha göster</button></div>` : ''}`;
    const d = $('#daha');
    if (d) d.addEventListener('click', () => { durum.gosterilen += 100; satirlariCiz(); });
  }

  // ---------- Ürün detayı ----------
  async function urunSayfasi(id) {
    menuCiz('genel');
    const d = await api('/urun/' + id);
    const u = d.urun;
    const k = d.konum;
    const enUcuz = d.fiyatlar.find((f) => f.durum === 'onayli' && f.aktif);
    const yuzdeKonum = k.enYuksek > k.enDusuk ? ((u.fiyat - k.enDusuk) / (k.enYuksek - k.enDusuk)) * 100 : 50;
    const altYazi = u.durum === 'rakip_ucuz' || u.durum === 'yakin'
      ? `<span style="color:#F3B4A9">${esc(u.enUcuz.firma)} sizden ${TL(u.fark)} ucuz satıyor.</span>`
      : u.durum === 'biz_ucuz' ? `<span style="color:#9FE0B5">Caddedeki en uygun fiyat bizde.</span>`
      : `<span style="color:#A9B2C3">Rakiplerde onaylı eşleşme yok.</span>`;
    $('#sayfa').innerHTML = `
      <a href="#/" style="font-weight:600;text-decoration:none">← Genel bakışa dön</a>
      <section class="dhero">
        <div class="ic">
          <span style="font-size:12px;font-weight:700;letter-spacing:.1em;color:#FFD3DE">BİZİM ÜRÜN</span>
          <h1>${esc(u.ad)}</h1>
          ${altYazi}
          ${u.link ? `<a href="${esc(u.link)}" target="_blank" rel="noopener" style="font-size:13px;font-weight:600">payasbebe.com'da aç ↗</a>` : ''}
        </div>
        <div class="kutular">
          <div class="kutu"><span>Bizim fiyat</span><b>${TL(u.fiyat)}</b></div>
          <div class="kutu ${enUcuz && enUcuz.fiyat < u.fiyat ? 'vurgu' : ''}"><span>En ucuz rakip</span><b>${enUcuz ? TL(enUcuz.fiyat) : '—'}</b></div>
          <div class="kutu"><span>Cadde ortalaması</span><b>${k.ortalama ? TL(k.ortalama) : '—'}</b></div>
        </div>
      </section>
      <div class="iki">
        <section class="kart genis" style="overflow:hidden">
          <div class="liste-bas" style="display:block">
            <h2>Caddede bu ürünün fiyatları</h2>
            <p style="margin:4px 0 0;font-size:13px;color:var(--soluk)">Ucuzdan pahalıya. Sistem benzer ürünü bulur; onay verilen eşleşme hesaba girer.</p>
          </div>
          ${d.fiyatlar.length ? `<div class="fsatir bas"><span>Firma</span><span class="sag">Fiyat</span><span class="c-degisim">Son değişim</span><span>Eşleşme</span></div>` +
            d.fiyatlar.map((f) => {
              const fark = Math.round((u.fiyat - f.fiyat) * 100) / 100;
              const renk = fark > 0 ? 'r-kirmizi' : fark < 0 ? 'r-yesil' : '';
              return `<div class="fsatir ${f.durum === 'oneri' ? 'oneri' : ''}">
                <span><b>${esc(f.firma)}</b><br><a href="${esc(f.link)}" target="_blank" rel="noopener" style="font-size:12px">${esc(f.rakipAd)} ↗</a>${u.link && f.link ? `<br><span style="display:inline-flex;gap:6px;flex-wrap:wrap;margin-top:6px"><a class="btn koyu kucuk" href="${esc(u.link)}" target="_blank" rel="noopener">Bizim sitede aç ↗</a><a class="btn kucuk" href="${esc(f.link)}" target="_blank" rel="noopener">Rakip sitede aç ↗</a></span>` : ''}</span>
                <span class="sag"><b class="${renk}">${TL(f.fiyat)}</b><br><span class="alt ${renk}" style="font-size:12px">${fark > 0 ? TL(fark) + ' ucuz' : fark < 0 ? TL(-fark) + ' pahalı' : 'aynı'}</span></span>
                <span class="c-degisim" style="font-size:13px;color:var(--orta)">${f.oncekiFiyat != null ? `${TL(f.oncekiFiyat)} → ${TL(f.fiyat)}<br>` : 'Değişmedi<br>'}<span class="r-soluk">${zaman(f.sonDegisim)}</span>${f.aktif ? '' : '<br><span class="r-turuncu">Sitede yok</span>'}</span>
                <span class="c-eslesme">${f.durum === 'onayli'
                  ? `<span class="cip yesil">Onaylı</span> <button class="btn kucuk" type="button" data-red="${f.eslesmeId}" style="margin-left:6px">Yanlış</button>`
                  : `<span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn koyu kucuk" type="button" data-onay="${f.eslesmeId}">Aynı ürün</button><button class="btn kucuk" type="button" data-red="${f.eslesmeId}">Değil</button><span class="r-soluk" style="font-size:12px;align-self:center">benzerlik %${Math.round(f.skor * 100)}</span></span>`}</span>
              </div>`;
            }).join('') : '<div class="bos">Bu ürün henüz hiçbir firmada eşleşmedi. Aşağıdan elle eşleştirebilirsiniz.</div>'}
          <div class="daha" style="text-align:left"><button class="btn" type="button" id="elle-eslestir">+ Elle eşleştir</button></div>
        </section>
        <div class="dar">
          ${k.toplam > 1 ? `<section class="kart konum">
            <h2>Fiyat konumumuz</h2>
            <div class="cubuk"><i style="width:${yuzdeKonum}%"></i><em style="left:${yuzdeKonum}%"></em></div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--soluk)"><span>En ucuz ${TL(k.enDusuk)}</span><span>En pahalı ${TL(k.enYuksek)}</span></div>
            <p style="margin:0;color:var(--orta);line-height:1.5">Bizimle birlikte ${k.toplam} satıcı içinde <b style="color:var(--yazi)">${k.sira}. sıradayız</b>.${k.sira > 1 ? ` ${k.sira - 1} firma bizden ucuz satıyor.` : ' En ucuz biziz.'}</p>
          </section>` : ''}
          ${grafik(d)}
        </div>
      </div>`;
    $('#sayfa').querySelectorAll('[data-onay]').forEach((b) => b.addEventListener('click', async () => { await api('/eslesme/' + b.dataset.onay, { method: 'POST', body: { durum: 'onayli' } }); urunSayfasi(id); }));
    $('#sayfa').querySelectorAll('[data-red]').forEach((b) => b.addEventListener('click', async () => { await api('/eslesme/' + b.dataset.red, { method: 'POST', body: { durum: 'red' } }); urunSayfasi(id); }));
    $('#elle-eslestir').addEventListener('click', () => elleEslestirPenceresi(u));
  }

  function grafik(d) {
    const g = d.gecmis;
    if (g.length < 2) return '';
    const W = 400, H = 150, p = 10;
    const fiyatlar = g.map((x) => x.fiyat);
    const min = Math.min(...fiyatlar), max = Math.max(...fiyatlar);
    const t0 = new Date(g[0].tarih).getTime(), t1 = new Date(g[g.length - 1].tarih).getTime() || t0 + 1;
    const x = (t) => p + ((new Date(t).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 2 * p);
    const y = (f) => (max === min ? H / 2 : p + (1 - (f - min) / (max - min)) * (H - 2 * p));
    const nokta = g.map((n, i) => (i ? `${x(n.tarih)},${y(g[i - 1].fiyat)} ` : '') + `${x(n.tarih)},${y(n.fiyat)}`).join(' ');
    return `<section class="kart grafik"><h2>Bizim fiyat geçmişimiz</h2>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Fiyat ${TL(g[0].fiyat)} ile ${TL(g[g.length - 1].fiyat)} arasında değişti"><polyline points="${nokta}" fill="none" stroke="#0F1B2D" stroke-width="2.5"/></svg>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--soluk)"><span>${zaman(g[0].tarih)}</span><span>${TL(min)} – ${TL(max)}</span></div></section>`;
  }

  async function elleEslestirPenceresi(urun) {
    const firmalar = (await api('/firmalar')).filter((f) => !f.bizim && f.urunSayisi);
    pencereAc(`
      <div class="p-bas"><div style="flex:1"><h2>Elle eşleştir</h2><p>${esc(urun.ad)}</p></div><button class="kapat-x" type="button" data-kapat aria-label="Kapat">×</button></div>
      <div class="p-ic">
        ${firmalar.length ? `<div class="alan"><label for="ee-firma">Firma</label><select id="ee-firma">${firmalar.map((f) => `<option value="${f.id}">${esc(f.ad)}</option>`).join('')}</select></div>
        <div class="alan"><label for="ee-ara">Onlardaki ürünü ara</label><input id="ee-ara" type="search" placeholder="Ürün adı yazın…"></div>
        <div class="ornekler" id="ee-sonuc"></div>` : '<div class="uyari-kutu bilgi">Henüz ürünü çekilmiş rakip firma yok.</div>'}
      </div>`);
    if (!firmalar.length) return;
    const yukle = async () => {
      const liste = await api(`/firmalar/${$('#ee-firma').value}/urunler?q=${encodeURIComponent($('#ee-ara').value)}`);
      $('#ee-sonuc').innerHTML = liste.length ? liste.map((r) => `<div><span>${esc(r.ad)}</span><span style="display:flex;gap:8px;align-items:center"><b>${TL(r.fiyat)}</b><button class="btn koyu kucuk" type="button" data-sec="${r.id}">Seç</button></span></div>`).join('') : '<div>Sonuç yok</div>';
      $('#ee-sonuc').querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', async () => {
        await api('/eslesme', { method: 'POST', body: { bizimUrunId: urun.id, rakipUrunId: b.dataset.sec } });
        pencereKapat(); urunSayfasi(urun.id);
      }));
    };
    let bekle;
    $('#ee-ara').addEventListener('input', () => { clearTimeout(bekle); bekle = setTimeout(yukle, 250); });
    $('#ee-firma').addEventListener('change', yukle);
    $('#ee-ara').value = urun.ad.split(' ').slice(0, 2).join(' ');
    yukle();
  }

  // ---------- Rakip firmalar ----------
  async function firmalarSayfasi() {
    menuCiz('firma');
    const firmalar = await api('/firmalar');
    const rakip = firmalar.filter((f) => !f.bizim);
    const biz = firmalar.find((f) => f.bizim);
    const say = (d) => rakip.filter((f) => f.durum === d).length;
    $('#sayfa').innerHTML = `
      ${ustBaslik('Yıldırım / Bursa · Vişne Caddesi', 'Rakip firmalar')}
      <section class="sayilar" aria-label="Durum">
        <div class="kart sayi"><span>Caddedeki firma</span><b>${rakip.length}</b></div>
        <div class="kart sayi yesil"><span>Bağlı</span><b>${say('bagli')}</b></div>
        <div class="kart sayi turuncu"><span>Oturumu düşen</span><b>${say('dustu') + say('hata')}</b></div>
        <div class="kart sayi"><span>Giriş bekleyen</span><b>${say('bekliyor')}</b></div>
      </section>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
        <h2>Firmalar</h2>
        <button class="btn koyu" type="button" id="yeni-firma">+ Yeni firma ekle</button>
      </div>
      <section class="firmalar">${[biz, ...rakip].filter(Boolean).map(firmaKarti).join('')}</section>`;
    $('#yeni-firma').addEventListener('click', () => firmaPenceresi(null));
    $('#sayfa').querySelectorAll('[data-giris]').forEach((b) => b.addEventListener('click', () => firmaPenceresi(firmalar.find((f) => f.id === b.dataset.giris))));
  }

  function firmaKarti(f) {
    const [dAd, dRenk] = f.bizim ? ['Bizim site', 'yesil'] : FIRMA_DURUM[f.durum] || FIRMA_DURUM.bekliyor;
    const bilgi = f.urunSayisi ? `${f.urunSayisi.toLocaleString('tr-TR')} ürün · ${zaman(f.sonTarama)}` : f.sonGiris ? 'Giriş: ' + zaman(f.sonGiris) : '';
    let butonlar;
    if (f.bizim) {
      butonlar = `<button class="btn" type="button" data-giris="${f.id}">Ayarlar</button><button class="btn koyu" type="button" data-tara-firma="${esc(f.ad)}">Şimdi tara</button>`;
    } else if (f.durum === 'bekliyor') {
      butonlar = `<button class="btn koyu" type="button" data-giris="${f.id}">Üyelik girişi yap</button>`;
    } else if (f.durum === 'dustu' || f.durum === 'hata') {
      butonlar = `<button class="btn turuncu" type="button" data-giris="${f.id}">${f.durum === 'dustu' ? 'Tekrar giriş yap' : 'Ayarları düzelt'}</button>`;
    } else {
      butonlar = `<button class="btn" type="button" data-giris="${f.id}">Ayarlar</button><button class="btn koyu" type="button" data-tara-firma="${esc(f.ad)}">Şimdi tara</button>`;
    }
    return `<div class="kart fkart ${f.durum === 'dustu' ? 'dustu' : ''}">
      <div class="bas"><div class="harf">${esc(f.ad.charAt(0))}</div><div style="min-width:0;flex:1"><b>${esc(f.ad)}</b><small>${esc(f.adres || f.siteAdresi || '')}</small></div></div>
      <div class="orta"><span class="cip ${dRenk}">${dAd}</span><span>${esc(bilgi)}</span></div>
      ${f.mesaj && (f.durum === 'dustu' || f.durum === 'hata') ? `<div class="mesaj">${esc(f.mesaj)}</div>` : ''}
      <div class="butonlar">${butonlar}</div>
    </div>`;
  }

  // Firma giriş / ayar penceresi
  function firmaPenceresi(f) {
    const yeni = !f;
    f = f || { ad: '', adres: '', siteAdresi: '', girisAdresi: '', listeAdresleri: [], kullanici: '', secici: {}, girisSecici: {}, maxSayfa: 30, girisGerekli: true };
    const s = f.secici || {}, gs = f.girisSecici || {};
    pencereAc(`
      <div class="p-bas"><div style="flex:1"><h2>${yeni ? 'Yeni firma' : esc(f.ad)}</h2><p>${f.bizim ? 'Kendi sitemizden fiyatlar çekilir.' : 'Bayi fiyatlarını görmek için firmanın sitesine üyelik girişi yapılır.'}</p></div><button class="kapat-x" type="button" data-kapat aria-label="Kapat">×</button></div>
      <form class="p-ic" id="firma-form" autocomplete="off">
        ${yeni ? `<div class="ikili"><div class="alan"><label for="ff-ad">Firma adı</label><input id="ff-ad" required></div><div class="alan"><label for="ff-adres">Adres</label><input id="ff-adres" placeholder="Vişne Cd. No:…"></div></div>` : ''}
        <div class="alan"><label for="ff-site">Site adresi</label><input id="ff-site" type="url" placeholder="https://www.firma.com" value="${esc(f.siteAdresi)}"></div>
        ${f.bizim ? '<div class="uyari-kutu bilgi">payasbebe.com bayi fiyatlarını üye girişiyle gösteriyor. Fiyatlarımızı görebilen bir bayi hesabının bilgilerini girin.</div>' : ''}
        ${`
        <div class="alan"><label for="ff-giris">Üye giriş sayfası</label><input id="ff-giris" type="url" placeholder="https://www.firma.com/uye-girisi" value="${esc(f.girisAdresi)}"></div>
        <div class="ikili">
          <div class="alan"><label for="ff-kul">Kullanıcı adı / e-posta</label><input id="ff-kul" autocomplete="off" value="${esc(f.kullanici)}"></div>
          <div class="alan"><label for="ff-sifre">Şifre</label><input id="ff-sifre" type="password" autocomplete="new-password" placeholder="${f.sifreKayitli ? '•••••• (kayıtlı)' : ''}"></div>
        </div>
        <small style="color:var(--soluk);font-size:12px;line-height:1.45">Şifre şifrelenerek saklanır. Robot bir sonraki taramada bu bilgilerle giriş yapar; oturum düşerse kendisi tekrar girer.</small>
        ${f.bizim ? '' : `<div class="uyari-kutu bilgi"><b>Kendim girmek istiyorum:</b> Siteye Chrome'da kendiniz girin (SMS kodu varsa onu da siz geçin), sonra araç çubuğundaki <b>payasbebefiyat bağlayıcı</b> eklentisine basıp "Bu siteyi panele bağla" deyin. Bu durumda yukarıdaki kullanıcı adı ve şifreyi boş bırakabilirsiniz.${f.durum === 'bagli' && f.mesaj && f.mesaj.includes('Tarayıcıdan') ? '<br><span class="r-yesil">Bu firma tarayıcıdan bağlandı.</span>' : ''}</div>`}`}
        <div class="alan"><label for="ff-liste">Ürün listesi sayfaları</label><textarea id="ff-liste" placeholder="Her satıra bir kategori ya da tüm ürünler sayfası">${esc((f.listeAdresleri || []).join('\n'))}</textarea><small>Fiyatların göründüğü liste sayfaları. “Sonraki sayfa” bağlantısı otomatik takip edilir.</small></div>
        <details class="gelismis">
          <summary>Gelişmiş ayarlar (genelde gerekmez)</summary>
          <div class="ikili">
            <div class="alan"><label for="ff-kart">Ürün kartı seçicisi</label><input id="ff-kart" placeholder="boş = otomatik" value="${esc(s.kart)}"></div>
            <div class="alan"><label for="ff-fiyat">Fiyat seçicisi</label><input id="ff-fiyat" placeholder="boş = otomatik" value="${esc(s.fiyat)}"></div>
            <div class="alan"><label for="ff-adsec">Ürün adı seçicisi</label><input id="ff-adsec" placeholder="boş = otomatik" value="${esc(s.ad)}"></div>
            <div class="alan"><label for="ff-sonraki">Sonraki sayfa seçicisi</label><input id="ff-sonraki" placeholder="boş = otomatik" value="${esc(s.sonraki)}"></div>
            ${`<div class="alan"><label for="ff-gk">Giriş: kullanıcı alanı</label><input id="ff-gk" placeholder="boş = otomatik" value="${esc(gs.kullanici)}"></div>
            <div class="alan"><label for="ff-gb">Giriş: buton</label><input id="ff-gb" placeholder="boş = otomatik" value="${esc(gs.buton)}"></div>`}
            <div class="alan"><label for="ff-max">En fazla sayfa</label><input id="ff-max" type="number" min="1" max="200" value="${f.maxSayfa || 30}"></div>
          </div>
        </details>
        <div id="ff-sonuc"></div>
      </form>
      <div class="p-alt">
        ${yeni ? `<button class="btn koyu" type="button" id="ff-kaydet">Firmayı ekle</button>` : `
          <button class="btn koyu" type="button" id="ff-giris-btn">Kaydet ve giriş yap</button>`}
        ${!yeni && !f.bizim ? `<button class="btn kucuk" type="button" id="ff-sil" style="flex:0 0 auto;color:var(--kirmizi)">Firmayı sil</button>` : ''}
      </div>`);

    const deger = (id) => { const el = $('#' + id); return el ? el.value : undefined; };
    const formVerisi = () => ({
      ad: yeni ? deger('ff-ad') : undefined,
      adres: yeni ? deger('ff-adres') : undefined,
      siteAdresi: deger('ff-site'),
      girisAdresi: deger('ff-giris'),
      kullanici: deger('ff-kul'),
      sifre: deger('ff-sifre') || undefined,
      listeAdresleri: (deger('ff-liste') || '').split(/\n+/).map((x) => x.trim()).filter(Boolean),
      maxSayfa: deger('ff-max'),
      secici: { kart: deger('ff-kart'), fiyat: deger('ff-fiyat'), ad: deger('ff-adsec'), sonraki: deger('ff-sonraki') },
      girisSecici: { kullanici: deger('ff-gk') || '', buton: deger('ff-gb') || '' }
    });
    const sonuc = (tip, html) => { $('#ff-sonuc').innerHTML = `<div class="uyari-kutu ${tip}">${html}</div>`; };
    const mesgul = async (btn, is) => {
      const eski = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="yukleniyor"></span> Bekleyin';
      try { await is(); } catch (e) { sonuc('kotu', esc(e.message)); } finally { btn.disabled = false; btn.innerHTML = eski; }
    };

    const kaydetBtn = $('#ff-kaydet');
    if (kaydetBtn) kaydetBtn.addEventListener('click', () => mesgul(kaydetBtn, async () => {
      if (yeni) {
        const v = formVerisi();
        if (!v.ad) return sonuc('kotu', 'Firma adı gerekli.');
        const yf = await api('/firmalar', { method: 'POST', body: v });
        pencereKapat(); await firmalarSayfasi(); firmaPenceresi(yf);
      } else {
        await api('/firmalar/' + f.id, { method: 'PUT', body: formVerisi() });
        sonuc('iyi', 'Kaydedildi.');
        firmalarSayfasi();
      }
    }));
    const girisBtn = $('#ff-giris-btn');
    if (girisBtn) girisBtn.addEventListener('click', () => mesgul(girisBtn, async () => {
      const r = await api(`/firmalar/${f.id}`, { method: 'PUT', body: { ...formVerisi(), girisIstegi: true } });
      const t = r.tarama;
      if (t && t.ok) { sonuc('iyi', t.sirada ? 'Kaydedildi. Robot şu an başka bir taramada; o biter bitmez bu firmaya giriş yapıp fiyatları çekecek.' : 'Kaydedildi. Robot şimdi giriş yapıp fiyatları çekiyor (birkaç dakika). Sonuç bildirim olarak gelecek.'); taramayiIzle(); }
      else if (t && t.anahtarYok) sonuc('kotu', `Kaydedildi, ama hemen taramak için Ayarlar'a GitHub anahtarı girilmeli. Şimdilik ${sonrakiTarama()} taramasında girecek.`);
      else sonuc('kotu', `Kaydedildi. Robot başlatılamadı (${t ? t.mesaj : 'bilinmeyen hata'}); ${sonrakiTarama()} taramasında girecek.`);
      firmalarSayfasi();
    }));
    const silBtn = $('#ff-sil');
    if (silBtn) silBtn.addEventListener('click', async () => {
      if (silBtn.dataset.emin !== '1') { silBtn.dataset.emin = '1'; silBtn.textContent = 'Emin misiniz? Tekrar basın'; return; }
      await api('/firmalar/' + f.id, { method: 'DELETE' });
      pencereKapat(); firmalarSayfasi();
    });
  }

  // ---------- Bildirimler ----------
  async function bildirimlerSayfasi() {
    menuCiz('zil');
    const b = await api('/bildirimler');
    $('#sayfa').innerHTML = `
      ${ustBaslik('Fiyat hareketleri', 'Bildirimler')}
      <div style="display:flex;flex-wrap:wrap;gap:10px">
        <button class="btn" type="button" id="hepsi-okundu" ${b.okunmamis ? '' : 'disabled'}>Hepsini okundu say</button>
      </div>
      <section class="kart" style="overflow:hidden">
        ${b.liste.length ? b.liste.map(bildirimSatiri).join('') : '<div class="bos">Henüz bildirim yok. Rakip bir üründe indirim olunca burada görünecek.</div>'}
      </section>`;
    okunduBagla($('#sayfa'));
    const h = $('#hepsi-okundu');
    h.addEventListener('click', async () => { await api('/bildirimler/okundu', { method: 'POST', body: { hepsi: true } }); await sayaciGuncelle(); bildirimlerSayfasi(); });
  }

  // ---------- Ayarlar ----------
  async function ayarlarSayfasi() {
    menuCiz('ayar');
    const a = await api('/ayarlar');
    $('#sayfa').innerHTML = `
      ${ustBaslik('Panel', 'Ayarlar')}
      <section class="kart" style="padding:22px;display:flex;flex-direction:column;gap:14px;max-width:720px">
        <h2>Genel</h2>
        <div class="ikili">
          <div class="alan"><label for="a-ad">Karşılama adı</label><input id="a-ad" value="${esc(a.selamAdi || 'Gökhan Bey')}"></div>
          <div class="alan"><label for="a-esik">“Çok yakın” sınırı (%)</label><input id="a-esik" type="number" min="0" max="50" value="${a.yakinEsigiYuzde}"><small>Rakip bu oranın altında ucuzsa turuncu, üstündeyse kırmızı gösterilir.</small></div>
        </div>
        <div class="alan"><label>Otomatik tarama saatleri</label><div style="font-weight:600">09:00 · 13:00 · 17:00</div><small>Robot bu saatlerde bütün firmaları tarar.</small></div>
        <div><button class="btn koyu" type="button" id="a-kaydet">Kaydet</button> <span id="a-sonuc" class="r-yesil" style="margin-left:8px"></span></div>
      </section>
      <section class="kart" style="padding:22px;display:flex;flex-direction:column;gap:14px;max-width:720px">
        <h2>Bizim fiyatları elle yükle</h2>
        <p style="margin:0;color:var(--orta);line-height:1.5">Sitede görünmeyen bayi fiyatlarımızı Excel'den kopyalayıp yapıştırabilirsiniz. Her satır: <b>Ürün adı ; Fiyat</b> (Excel'den sütun kopyalarsanız sekme de olur).</p>
        <div class="alan"><label for="a-csv">Fiyat listesi</label><textarea id="a-csv" style="min-height:140px" placeholder="Welsoft Bebek Battaniyesi 100x120;750"></textarea></div>
        <div><button class="btn koyu" type="button" id="a-yukle">Yükle</button> <span id="a-yukle-sonuc" style="margin-left:8px"></span></div>
      </section>
      <section class="kart" id="a-gh" style="padding:22px;display:flex;flex-direction:column;gap:14px;max-width:720px">
        <h2>“Şimdi tara” düğmesi ${a.githubAnahtari ? '<span class="cip yesil" style="margin-left:6px">Açık</span>' : '<span class="cip gri" style="margin-left:6px">Kapalı</span>'}</h2>
        <p style="margin:0;color:var(--orta);line-height:1.55">Düğmeye basınca robot planlı saati beklemeden hemen çalışır. Bunun için robotun bulunduğu GitHub deposuna bir kerelik bir anahtar girilir.</p>
        <ol style="margin:0;padding-left:20px;color:var(--orta);line-height:1.7;font-size:13px">
          <li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com/settings/personal-access-tokens/new</a> adresini açın.</li>
          <li>İsim: <b>payasbebefiyat</b>, süre: <b>No expiration</b> (ya da 1 yıl).</li>
          <li>Repository access: <b>Only select repositories</b> → <b>payasbebefiyat</b>.</li>
          <li>Permissions → Repository → <b>Actions: Read and write</b>.</li>
          <li><b>Generate token</b> deyip çıkan anahtarı kopyalayın ve aşağıya yapıştırın.</li>
        </ol>
        <div class="alan"><label for="a-gh-anahtar">GitHub anahtarı</label><input id="a-gh-anahtar" type="password" autocomplete="off" placeholder="${a.githubAnahtari ? '•••••• (kayıtlı)' : 'github_pat_…'}"></div>
        <div><button class="btn koyu" type="button" id="a-gh-kaydet">Kaydet</button> <span id="a-gh-sonuc" style="margin-left:8px"></span></div>
      </section>
      <section class="kart" style="padding:22px;display:flex;flex-direction:column;gap:14px;max-width:720px">
        <h2>Uygulama olarak kur</h2>
        <p style="margin:0;color:var(--orta);line-height:1.55">payasbebefiyat bilgisayarda ve telefonda ayrı bir uygulama gibi açılır, ana ekranda Payas Bebe ikonuyla durur.</p>
        ${kurulumIstegi ? '<div><button class="btn koyu" type="button" id="a-kur">Bu cihaza kur</button></div>' : ''}
        <div style="display:grid;gap:10px;color:var(--orta);line-height:1.55;font-size:13px">
          <div><b style="color:var(--yazi)">Bilgisayar (Chrome / Edge):</b> Adres çubuğunun sağındaki “Yükle” simgesine basın. Simge yoksa menü (⋮) → <i>Kaydet ve paylaş → Kısayol oluştur</i> → “Pencere olarak aç” işaretleyin.</div>
          <div><b style="color:var(--yazi)">iPhone (Safari):</b> Paylaş düğmesi → <i>Ana Ekrana Ekle</i>.</div>
          <div><b style="color:var(--yazi)">Android (Chrome):</b> Menü (⋮) → <i>Ana ekrana ekle</i> veya <i>Uygulamayı yükle</i>.</div>
        </div>
      </section>
      <section class="kart" style="padding:22px;display:flex;flex-direction:column;gap:14px;max-width:720px">
        <h2>Logo</h2>
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          <img src="/marka/ikon-192.png?${Date.now()}" alt="Uygulama ikonu" width="72" height="72" style="border-radius:16px;border:1px solid var(--cizgi)" onerror="this.style.display='none'">
          <span style="color:var(--orta);font-size:13px;line-height:1.5;flex:1 1 240px">Logo payasbebe.com'dan alınır, uygulama ikonu bundan çizilir. Logo değişirse yeni resim adresini yazıp kaydedin.</span>
        </div>
        <div class="alan"><label for="a-logo">Logo resim adresi</label><input id="a-logo" type="url" value="${esc(a.logoAdresi || 'https://i.hizliresim.com/2r7kfdj.png')}"></div>
        <div><button class="btn" type="button" id="a-logo-yenile">Logoyu yenile</button> <span id="a-logo-sonuc" style="margin-left:8px"></span></div>
      </section>`;
    $('#a-gh-kaydet').addEventListener('click', async (e) => {
      const sonuc = $('#a-gh-sonuc');
      e.target.disabled = true; sonuc.className = ''; sonuc.textContent = 'Deneniyor…';
      try {
        await api('/github-anahtari', { method: 'POST', body: { anahtar: $('#a-gh-anahtar').value } });
        sonuc.className = 'r-yesil'; sonuc.textContent = 'Kaydedildi. “Şimdi tara” artık çalışıyor.';
        $('#a-gh-anahtar').value = '';
      } catch (er) { sonuc.className = 'r-kirmizi'; sonuc.textContent = er.message; }
      e.target.disabled = false;
    });
    const kurBtn = $('#a-kur');
    if (kurBtn) kurBtn.addEventListener('click', async () => { kurulumIstegi.prompt(); await kurulumIstegi.userChoice; kurulumIstegi = null; ayarlarSayfasi(); });
    $('#a-logo-yenile').addEventListener('click', async (e) => {
      e.target.disabled = true; $('#a-logo-sonuc').textContent = 'Hazırlanıyor…';
      await api('/ayarlar', { method: 'PUT', body: { logoAdresi: $('#a-logo').value } }).catch(() => {});
      $('#a-logo-sonuc').textContent = 'Kaydedildi; ikon bir sonraki taramada yenilenecek.';
    });
    $('#a-kaydet').addEventListener('click', async () => {
      durum.ayarlar = await api('/ayarlar', { method: 'PUT', body: {
        selamAdi: $('#a-ad').value.trim(),
        yakinEsigiYuzde: $('#a-esik').value
      } });
      $('#a-sonuc').textContent = 'Kaydedildi';
    });
    $('#a-yukle').addEventListener('click', async () => {
      const r = await api('/bizim-fiyatlar', { method: 'POST', body: { metin: $('#a-csv').value } });
      $('#a-yukle-sonuc').textContent = r.sayi + ' ürün yüklendi';
    });
  }

  // ---------- Pencere ----------
  function pencereAc(html) {
    $('#pencere-yeri').innerHTML = `<div class="perde" id="perde"><div class="pencere" role="dialog" aria-modal="true">${html}</div></div>`;
    $('#perde').addEventListener('click', (e) => { if (e.target.id === 'perde' || e.target.closest('[data-kapat]')) pencereKapat(); });
    const ilk = $('#perde input, #perde select, #perde button');
    if (ilk) ilk.focus();
  }
  function pencereKapat() { $('#pencere-yeri').innerHTML = ''; }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') pencereKapat(); });

  // ---------- Bildirim sayacı (ekrana açılır pencere çıkmaz; zil ve listede görünür) ----------
  function zilHtml(n) {
    return `${IKON.zil}${n ? `<span class="nokta">${n > 99 ? '99+' : n}</span>` : ''}`;
  }
  async function sayaciGuncelle() {
    const b = await api('/bildirimler?okunmamis=1').catch(() => null);
    if (!b) return [];
    const degisti = b.okunmamis !== durum.okunmamis;
    durum.okunmamis = b.okunmamis;
    document.title = (b.okunmamis ? `(${b.okunmamis}) ` : '') + 'payasbebefiyat';
    if ('setAppBadge' in navigator) { try { b.okunmamis ? navigator.setAppBadge(b.okunmamis) : navigator.clearAppBadge(); } catch {} }
    const aktif = ($('#menu .aktif') || {}).textContent || '';
    menuCiz(aktif.startsWith('Rakip') ? 'firma' : aktif.startsWith('Bildirim') ? 'zil' : aktif.startsWith('Ayar') ? 'ayar' : 'genel');
    document.querySelectorAll('.zil').forEach((z) => { z.innerHTML = zilHtml(b.okunmamis); z.setAttribute('aria-label', `Bildirimler, ${b.okunmamis} yeni`); });
    if (degisti && (location.hash === '' || location.hash === '#/')) sonBildirimleriCiz();
    return b.liste;
  }

  // Bir sonraki planlı tarama saati (robot GitHub'da 09:00, 13:00, 17:00'de çalışır)
  function sonrakiTarama() {
    const saatler = ['09:00', '13:00', '17:00'];
    const d = new Date();
    const su = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const s = saatler.find((x) => x > su);
    return s ? 'bugün ' + s : 'yarın ' + saatler[0];
  }

  // ---------- Yönlendirme ----------
  async function yonlendir() {
    const h = location.hash || '#/';
    if (/^#\/|^#$/.test(h)) pencereKapat();
    try {
      if (h.startsWith('#/urun/')) await urunSayfasi(h.slice(7));
      else if (h === '#/firmalar') await firmalarSayfasi();
      else if (h === '#/bildirimler') await bildirimlerSayfasi();
      else if (h === '#/ayarlar') await ayarlarSayfasi();
      else if (h === '#/' || h === '#') await genelBakis();
      else return; // sayfa içi bağlantı (#dikkat vb.)
    } catch (e) {
      $('#sayfa').innerHTML = `<div class="kart bos">Bir sorun oldu: ${esc(e.message)}<br><br><a class="btn" href="#/">Ana sayfa</a></div>`;
    }
  }
  window.addEventListener('hashchange', () => { if (!/^#\/|^#$/.test(location.hash) && location.hash) return; yonlendir(); window.scrollTo(0, 0); });

  // ---------- Şimdi tara: GitHub'daki robotu hemen çalıştırır ----------
  const taramaDurum = { calisiyor: false, zamanlayici: null, yuzde: null, metin: '' };
  function taraButonlariniGuncelle() {
    const y = taramaDurum.yuzde;
    const yazi = y != null ? `Taranıyor %${y}` : 'Taranıyor…';
    document.querySelectorAll('[data-tara-hepsi]').forEach((b) => {
      b.disabled = taramaDurum.calisiyor;
      b.innerHTML = taramaDurum.calisiyor ? `<span class="yukleniyor"></span> ${yazi}` : 'Şimdi tara';
    });
    document.querySelectorAll('[data-tara-firma]').forEach((b) => { b.disabled = taramaDurum.calisiyor; });
    // İlerleme çubuğu: tara düğmelerinin altında
    document.querySelectorAll('.ilerleme').forEach((x) => x.remove());
    if (taramaDurum.calisiyor) {
      document.querySelectorAll('[data-tara-hepsi]').forEach((b) => {
        if (b.closest('.ust')) return; // üst başlıkta çubuk yok (yalnız düğme yazısı)
        b.insertAdjacentHTML('afterend', `<div class="ilerleme" title="${esc(taramaDurum.metin)}"><i style="width:${y != null ? Math.max(3, y) : 8}%"${y == null ? ' class="belirsiz"' : ''}></i></div>`);
      });
    }
    const alt = $('#sonraki-tarama');
    if (alt) alt.textContent = taramaDurum.calisiyor ? (taramaDurum.metin || 'Tarama başlıyor…') + (y != null ? ` · %${y}` : '') : 'Sonraki tarama: ' + sonrakiTarama();
  }
  async function taramaKontrol() {
    const d = await api('/tara-durum').catch(() => null);
    if (d && (d.durum === 'completed' || d.durum === null)) {
      clearInterval(taramaDurum.zamanlayici);
      taramaDurum.calisiyor = false; taramaDurum.yuzde = null; taramaDurum.metin = '';
      taraButonlariniGuncelle();
      await sayaciGuncelle();
      yonlendir();
      return;
    }
    if (d) {
      taramaDurum.yuzde = d.yuzde ?? null;
      taramaDurum.metin = d.metin || (d.durum === 'queued' ? 'Robot sırada, birazdan başlayacak' : 'Robot hazırlanıyor (tarayıcı kuruluyor)');
      taraButonlariniGuncelle();
    }
  }
  function taramayiIzle() {
    taramaDurum.calisiyor = true;
    taraButonlariniGuncelle();
    clearInterval(taramaDurum.zamanlayici);
    taramaDurum.zamanlayici = setInterval(taramaKontrol, 5000);
    setTimeout(taramaKontrol, 1500);
  }
  async function taramaBaslat(firma) {
    // Chrome eklentisi kuruluysa rakipleri o tarar (sizin tarayıcınızda, sizin oturumunuzla)
    const bizimAd = (durum.firmalar || []).find((x) => x.bizim)?.ad || 'Payas Bebe';
    if (document.documentElement.dataset.pbfEklenti === '2' && firma !== bizimAd) {
      window.postMessage({ tip: 'pbf-tara', firma: firma || '' }, location.origin);
      setTimeout(taramayiIzle, 3000);
      return;
    }
    try {
      const r = await api('/tara', { method: 'POST', body: { firma: firma || '' } });
      if (r.ok) taramayiIzle();
    } catch (e) {
      if (/GitHub anahtarı/.test(e.message)) { location.hash = '#/ayarlar'; setTimeout(() => { const k = $('#a-gh'); if (k) k.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 400); }
      else alert(e.message);
    }
  }
  document.addEventListener('click', (e) => {
    const y = e.target.closest('[data-yenile]');
    if (y) {
      y.querySelector('svg').style.animation = 'don .8s linear infinite';
      Promise.all([yonlendir(), sayaciGuncelle()]).finally(() => { const s = document.querySelector('[data-yenile] svg'); if (s) s.style.animation = ''; });
      return;
    }
    const iki = e.target.closest('[data-iki]');
    if (iki) {
      const [bizim, rakip] = iki.dataset.iki.split('|');
      if (document.documentElement.dataset.pbfEklenti) {
        window.postMessage({ tip: 'pbf-iki-sekme', adresler: [bizim, rakip] }, location.origin);
        return;
      }
      // Eklenti yoksa: Chrome tek tıkla sadece bir sekmeye izin verir. Bizdekini açıp ikinci düğmeyi gösteriyoruz.
      const a = window.open(bizim, '_blank');
      try { if (a) a.opener = null; } catch {}
      iki.outerHTML = `<a class="btn koyu kucuk" href="${esc(rakip)}" target="_blank" rel="noopener" style="margin-top:6px;display:inline-flex">${a ? 'Şimdi rakipteki ürünü aç ↗' : 'Rakipteki ürünü aç ↗'}</a>${a ? '' : ` <a class="btn kucuk" href="${esc(bizim)}" target="_blank" rel="noopener" style="margin-top:6px;display:inline-flex">Bizdeki ürünü aç ↗</a>`}`;
      return;
    }
    const h = e.target.closest('[data-tara-hepsi]');
    if (h) return taramaBaslat('');
    const f = e.target.closest('[data-tara-firma]');
    if (f) { f.innerHTML = '<span class="yukleniyor"></span> Başlatıldı'; return taramaBaslat(f.dataset.taraFirma); }
  });

  // ---------- Uygulama olarak kurma (bilgisayar ve telefon) ----------
  let kurulumIstegi = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); kurulumIstegi = e; });
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});

  try { durum.firma = localStorage.getItem('pbf-firma') || ''; } catch {}
  (async function basla() {
    durum.ayarlar = await api('/ayarlar').catch(() => ({}));
    // Kenar çubuğundaki "Son tarama" yazısı her sayfada doğru görünsün
    api('/firmalar').then((fl) => {
      const son = fl.map((f) => f.sonTarama).filter(Boolean).sort().pop();
      if (son && $('#son-tarama')) $('#son-tarama').textContent = 'Son tarama: ' + zaman(son);
    }).catch(() => {});
    await yonlendir();
    await sayaciGuncelle();
    setInterval(sayaciGuncelle, 45000);
    $('#sonraki-tarama').textContent = 'Sonraki tarama: ' + sonrakiTarama();
    const td = await api('/tara-durum').catch(() => null);
    if (td && td.durum && td.durum !== 'completed') taramayiIzle();
  })();
})();
