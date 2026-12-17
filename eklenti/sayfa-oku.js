// Bu dosya robot/tarayici.js'deki ürün okuma kodunun aynısıdır (sayfa içinde çalışır). Robot değişirse buraya da kopyalanır.
function sayfadanUrunler(secici) {
  const fiyatRe = /(?:₺|TL|TRY)\s*\d[\d.,]*|\d[\d.\s]*(?:,\d{1,2})?\s*(?:₺|TL|TRY)/gi;
  const temiz = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const eskiMi = (el) => !!el.closest('del, s, strike, [class*="old" i], [class*="eski" i], [class*="regular" i], [class*="list-price" i]');
  const mutlak = (h) => { try { return new URL(h, location.href).href; } catch { return ''; } };
  // Renk seçenekleri kutusundaki küçük resim/yazılar ürünün kendisi değildir
  const RENK_SINIF = /^(other-?)?colou?rs?(-?(content|list|options|box|wrap|secenek))?$|swatch|othercolou?rs|^renk(ler|secenek)?$|^variant-?colou?rs?$/i;
  const renkIcinde = (e, kart) => {
    for (let x = e; x && x !== kart; x = x.parentElement) if ([...x.classList].some((c) => RENK_SINIF.test(c))) return true;
    return false;
  };
  // "TL" yazısı yerine simge kullanan siteler (örn. <i class="icon-tl"></i>1113.75): simgeye ₺ yazılır ki fiyat tanınsın
  for (const ik of document.querySelectorAll('i[class*="icon-tl" i], i[class*="fa-try" i], i[class*="lira" i], span[class*="icon-tl" i], [class*="tl-icon" i]')) {
    if (!(ik.textContent || '').trim()) ik.textContent = '₺';
  }

  function fiyatlar(kart) {
    const yeni = [], eski = [];
    const yaprak = [...kart.querySelectorAll('*')].filter((e) => e.children.length <= 2 && (e.textContent || '').length < 60);
    for (const e of yaprak) {
      const m = (e.textContent || '').match(fiyatRe);
      if (!m) continue;
      (eskiMi(e) ? eski : yeni).push(m[0]);
    }
    return { yeni, eski };
  }

  function kartOku(kart) {
    let ad = '';
    if (secici.ad) ad = temiz(kart.querySelector(secici.ad)?.textContent);
    if (!ad) {
      const aday = [...kart.querySelectorAll('h1,h2,h3,h4,h5,[class*="name" i],[class*="title" i],[class*="baslik" i],[class*="isim" i]')].find((e) => !renkIcinde(e, kart) && temiz(e.textContent).length > 3);
      ad = temiz(aday?.textContent);
    }
    if (!ad) {
      const linkler = [...kart.querySelectorAll('a')].filter((a) => !renkIcinde(a, kart)).map((a) => temiz(a.getAttribute('title') || a.textContent));
      ad = linkler.sort((a, b) => b.length - a.length)[0] || '';
    }
    if (!ad) {
      // İsim sınıfsız bir kutudaysa: karttaki en uzun, fiyat olmayan yazı
      const yazilar = [...kart.querySelectorAll('div,span,p,strong,b')]
        .filter((e) => e.children.length <= 1 && !renkIcinde(e, kart))
        .map((e) => temiz(e.textContent))
        .filter((t) => t.length >= 8 && t.length <= 160 && /[a-zçğıöşü]{3}/i.test(t) && !(fiyatRe.lastIndex = 0, fiyatRe.test(t)) && !/sepete|satın al|incele|stok|adet|kdv/i.test(t));
      fiyatRe.lastIndex = 0;
      ad = yazilar.sort((a, b) => b.length - a.length)[0] || '';
    }
    let fiyatMetin = '', eskiMetin = '';
    if (secici.fiyat) {
      fiyatMetin = temiz(kart.querySelector(secici.fiyat)?.textContent);
    } else {
      const f = fiyatlar(kart);
      fiyatMetin = f.yeni.join(' | ');
      eskiMetin = f.eski[0] || '';
    }
    const a = secici.link ? kart.querySelector(secici.link) : [...kart.querySelectorAll('a[href]')].find((x) => !/^(javascript|#)/i.test(x.getAttribute('href') || '#') && !renkIcinde(x, kart));
    const link = a ? mutlak(a.getAttribute('href')) : '';
    // Ürün fotoğrafı (tembel yüklemedeki data-src vb. dahil)
    let resim = '';
    const img = secici.resim ? kart.querySelector(secici.resim) : ([...kart.querySelectorAll('img')].find((x) => !renkIcinde(x, kart)) || kart.querySelector('img'));
    if (img) {
      const aday = img.getAttribute('data-src') || img.getAttribute('data-original') || img.getAttribute('data-lazy') || img.getAttribute('data-srcset') || img.getAttribute('srcset') || img.currentSrc || img.getAttribute('src') || '';
      const ilk = aday.split(',')[0].trim().split(' ')[0];
      if (ilk && !ilk.startsWith('data:')) resim = mutlak(ilk);
    }
    return { ad, fiyatMetin, eskiMetin, link, resim };
  }

  let kartlar = [];
  if (secici.kart) {
    kartlar = [...document.querySelectorAll(secici.kart)];
  } else {
    // Otomatik algılama: fiyat içeren elemanlardan yukarı çıkıp tekrar eden kart yapısını bul
    const sayac = new Map();
    const fiyatElemanlari = [...document.querySelectorAll('body *')].filter(
      (e) => e.children.length <= 2 && (e.textContent || '').length < 40 && fiyatRe.test(e.textContent || '') && (fiyatRe.lastIndex = 0, true)
    );
    for (const fe of fiyatElemanlari) {
      let el = fe.parentElement;
      for (let i = 0; i < 7 && el && el !== document.body; i++, el = el.parentElement) {
        if (el.querySelector('a[href]') && (el.textContent || '').length > 15) {
          const imza = el.tagName + '.' + [...el.classList].sort().join('.');
          if (!sayac.has(imza)) sayac.set(imza, new Set());
          sayac.get(imza).add(el);
          break;
        }
      }
    }
    const enIyi = [...sayac.values()].filter((s) => s.size >= 2).sort((a, b) => b.size - a.size)[0];
    kartlar = enIyi ? [...enIyi] : [];
  }
  return kartlar.map(kartOku).filter((u) => u.ad && u.fiyatMetin);
}
function menuKategorileri() {
  const bolge = document.querySelectorAll('header a[href], nav a[href], [class*="menu" i] a[href], [class*="kategori" i] a[href], [class*="category" i] a[href]');
  const set = new Set();
  for (const a of bolge) {
    try {
      const u = new URL(a.getAttribute('href'), location.href);
      if (u.origin !== location.origin || u.hash || /giris|login|uye|sepet|cart|hesap|iletisim|hakkimizda|blog|sss|kvkk|sozlesme|odeme|favori/i.test(u.pathname)) continue;
      if (u.pathname.length < 2 || u.pathname.split('/').filter(Boolean).length > 3) continue;
      set.add(u.href);
    } catch {}
  }
  return [...set].slice(0, 60);
}
function sonrakiAdres(secici) {
  let a = secici && secici.sonraki ? document.querySelector(secici.sonraki) : null;
  if (!a) a = document.querySelector('a[rel="next"], .pagination a.next, .pagination .next a, a[aria-label*="next" i], a[aria-label*="sonraki" i]');
  if (!a) a = [...document.querySelectorAll('a[href]')].find((x) => /^(sonraki|›|»|next)$/i.test(x.textContent.trim()));
  const h = a && a.getAttribute('href');
  if (!h || h === '#' || h.startsWith('javascript')) return null;
  try { return new URL(h, location.href).href; } catch { return null; }
}
async function asagiKaydir() {
  for (let i = 0; i < 5; i++) {
    const h = document.body.scrollHeight;
    window.scrollTo(0, h);
    await new Promise((r) => setTimeout(r, 500));
    if (document.body.scrollHeight === h) break;
  }
}
// Sayfalamadaki en büyük sayfa numarası (ilerleme yüzdesi için)
function sonSayfaNo() {
  let enBuyuk = 0;
  for (const a of document.querySelectorAll('a[href]')) {
    const m = (a.getAttribute('href') || '').match(/[?&](?:page|sayfa|p|pg|pagenumber)=(\d{1,4})\b/i);
    if (m) enBuyuk = Math.max(enBuyuk, Number(m[1]));
  }
  for (const a of document.querySelectorAll('[class*="pag" i] a, [class*="sayfa" i] a')) {
    const t = a.textContent.trim();
    if (/^\d{1,4}$/.test(t)) enBuyuk = Math.max(enBuyuk, Number(t));
  }
  return enBuyuk || null;
}
globalThis.pbf = {
  async oku(secici) {
    await asagiKaydir();
    return {
      urunler: sayfadanUrunler(secici || {}),
      sonraki: sonrakiAdres(secici || {}),
      sonSayfa: sonSayfaNo(),
      sifre: !!document.querySelector('input[type="password"]'),
      engel: /bir dakika|just a moment|güvenlik doğrulaması|verify you are human|attention required/i.test(document.title + ' ' + (document.body ? document.body.innerText.slice(0, 400) : '')),
      adres: location.href
    };
  },
  kategoriler: menuKategorileri
};
