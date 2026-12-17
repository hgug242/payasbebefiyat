// Playwright ile firma sitelerine giriş ve ürün/fiyat çekme (GitHub Actions'ta çalışır)
const { chromium } = require('playwright');

const TARAYICI_AYAR = { args: ['--disable-blink-features=AutomationControlled'] };
const KULLANICI_AJANI =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function fiyatCoz(metin) {
  if (metin == null) return null;
  let s = String(metin).replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

async function baglam(firma, headless = true) {
  const tarayici = await chromium.launch({ headless, ...TARAYICI_AYAR });
  const context = await tarayici.newContext({
    userAgent: KULLANICI_AJANI,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    viewport: { width: 1366, height: 900 },
    storageState: firma.oturum || undefined
  });
  return { tarayici, context };
}

async function sifreAlaniVarMi(page) {
  return page.locator('input[type="password"]:visible').count().then((n) => n > 0).catch(() => false);
}

// --- Kullanıcı adı + şifre ile otomatik giriş ---
async function otomatikGiris(firma) {
  const kullanici = firma.kullanici;
  const sifre = firma.sifre;
  if (!firma.girisAdresi) return { ok: false, mesaj: 'Giriş sayfası adresi girilmemiş.' };
  if (!kullanici || !sifre) return { ok: false, mesaj: 'Kullanıcı adı veya şifre eksik.' };

  const { tarayici, context } = await baglam(firma, true);
  try {
    const page = await context.newPage();
    await page.goto(firma.girisAdresi, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(800);

    const s = firma.girisSecici || {};
    // Şifre kutusu görünmüyorsa (giriş penceresi bir düğmeyle açılıyorsa) "Giriş / Üye Girişi" düğmesine bas
    if (!s.sifre && !(await page.locator('input[type="password"]:visible').count())) {
      const ac = page.locator('a:has-text("Üye Girişi"), button:has-text("Üye Girişi"), a:has-text("Giriş Yap"), button:has-text("Giriş Yap"), a:has-text("Giriş"), button:has-text("Giriş"), a:has-text("Oturum Aç"), a:has-text("Login"), a:has-text("Bayi Girişi")').first();
      if (await ac.count()) { await ac.click().catch(() => {}); await page.waitForTimeout(1500); }
    }
    const sAlan = page.locator(s.sifre || 'input[type="password"]:visible').first();
    if (!(await sAlan.count())) return { ok: false, mesaj: 'Giriş sayfasında şifre alanı bulunamadı. Giriş sayfası adresini kontrol edin.' };
    // Kullanıcı adı ve düğme, şifre kutusuyla aynı formda aranır (sayfadaki arama kutusuna yazılmasın)
    const form = sAlan.locator('xpath=ancestor::form[1]');
    const kapsam = (await form.count()) ? form : page;
    const kAlan = s.kullanici
      ? page.locator(s.kullanici).first()
      : kapsam.locator('input[type="email"]:visible, input[type="text"]:visible, input[type="tel"]:visible, input:not([type]):visible').first();
    if (!(await kAlan.count())) return { ok: false, mesaj: 'Giriş sayfasında kullanıcı adı kutusu bulunamadı.' };
    await kAlan.fill(kullanici);
    await sAlan.fill(sifre);
    const buton = s.buton
      ? page.locator(s.buton).first()
      : kapsam.locator('button[type="submit"]:visible, input[type="submit"]:visible, button:has-text("Giriş"):visible, button:has-text("Giris"):visible, button:has-text("Login"):visible, button:has-text("Oturum"):visible').first();
    await Promise.all([
      page.waitForLoadState('domcontentloaded').catch(() => {}),
      (await buton.count()) ? buton.click() : sAlan.press('Enter')
    ]);
    await page.waitForTimeout(3000);

    if (await sifreAlaniVarMi(page)) {
      const uyari = await page.locator('.alert:visible, .error:visible, [class*="hata" i]:visible, [role="alert"]:visible').first().textContent().catch(() => '');
      return { ok: false, mesaj: 'Giriş olmadı: şifre ekranı hâlâ açık.' + (uyari && uyari.trim() ? ' Sitenin mesajı: "' + uyari.trim().slice(0, 120) + '"' : ' Kullanıcı adı ve şifreyi kontrol edin.') };
    }
    firma.oturum = await context.storageState();
    return { ok: true, mesaj: 'Giriş yapıldı.' };
  } catch (e) {
    return { ok: false, mesaj: 'Giriş hatası: ' + e.message.split('\n')[0] };
  } finally {
    await tarayici.close().catch(() => {});
  }
}

// --- Sayfadaki ürün kartlarını çıkaran kod (tarayıcı içinde çalışır) ---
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

async function sonrakiSayfa(page, secici) {
  const sec = secici.sonraki ||
    'a[rel="next"], .pagination a.next, .pagination .next a, a[aria-label*="next" i], a[aria-label*="sonraki" i], a:has-text("Sonraki"), a:has-text("›"), a:has-text("»")';
  const link = page.locator(sec).first();
  if (!(await link.count())) return null;
  const href = await link.getAttribute('href').catch(() => null);
  if (!href || href === '#' || href.startsWith('javascript')) return null;
  return new URL(href, page.url()).href;
}

async function asagiKaydir(page) {
  for (let i = 0; i < 6; i++) {
    const once = await page.evaluate(() => document.body.scrollHeight);
    await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(600);
    const sonra = await page.evaluate(() => document.body.scrollHeight);
    if (sonra === once) break;
  }
}

// Sayfa 2 adresinden sayfa numarası kalıbını çıkarır: "...?sayfa=2" -> n => "...?sayfa=n"
function sayfaKalibi(adres2) {
  try {
    const u = new URL(adres2);
    for (const [k, v] of u.searchParams) {
      if (v === '2') return (n) => { const x = new URL(adres2); x.searchParams.set(k, String(n)); return x.href; };
    }
    const m = u.pathname.match(/^(.*[\/\-_](?:page|sayfa|p)?[\/\-_=]?)2(\/?)$/i);
    if (m) return (n) => { const x = new URL(adres2); x.pathname = m[1] + n + m[2]; return x.href; };
  } catch {}
  return null;
}

// Liste adresi sitenin ana sayfasıysa TÜM ürünlerin listelendiği sayfayı bulur.
// Önce bilinen "tüm ürünler" adreslerini dener; yoksa menüdeki kategori bağlantılarını döndürür.
const TUM_URUN_YOLLARI = ['/urunler/all?siralama=kayitz', '/urunler/all', '/tum-urunler', '/tum-urunler.html', '/urunler', '/magaza', '/shop', '/products'];
function anaSayfaMi(adres) {
  try { return /^\/?(index(\.\w+)?|site\/index|anasayfa|home)?\/?$/i.test(new URL(adres).pathname); } catch { return false; }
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
async function tumSiteAdresleri(page, adres, secici) {
  const kok = new URL(adres).origin;
  for (const yol of TUM_URUN_YOLLARI) {
    try {
      const r = await page.goto(kok + yol, { waitUntil: 'domcontentloaded', timeout: 30000 });
      if (!r || r.status() >= 400) continue;
      await page.waitForTimeout(600);
      if ((await page.evaluate(sayfadanUrunler, secici)).length >= 8) return [page.url()];
    } catch {}
  }
  try {
    await page.goto(adres, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(800);
    const kat = await page.evaluate(menuKategorileri);
    if (kat.length) return [adres, ...kat];
  } catch {}
  return [adres];
}

// --- Bir firmanın tüm liste sayfalarını tarar ---
// Sayfa adresleri numaralıysa (…?sayfa=2) 6 sekmeyle aynı anda tarar; değilse "sonraki" bağlantısını izler.
const ES_ZAMANLI = 6;
async function firmaTara(firma, { sadeceIlkSayfa = false, ilerle = () => {} } = {}) {
  const adresler = (firma.listeAdresleri || []).filter(Boolean);
  if (!adresler.length) return { ok: false, mesaj: 'Ürün listesi adresi girilmemiş.', urunler: [] };

  const { tarayici, context } = await baglam(firma, true);
  // Resim, yazı tipi ve video yüklenmesin: sayfalar çok daha hızlı açılır (resim adresleri yine okunur)
  if (process.env.RESIMSIZ !== '0') await context.route('**/*', (r) => (['image', 'font', 'media'].includes(r.request().resourceType()) ? r.abort() : r.continue())).catch(() => {});
  const urunler = [];
  const gorulen = new Set();
  let enCok = firma.maxSayfa || 30;
  let sonSayfa = 0, okunanSayfa = 0;

  async function sayfaOku(page, adres) {
    await page.goto(adres, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(500);
    await asagiKaydir(page);
    const bulunan = await page.evaluate(sayfadanUrunler, firma.secici || {});
    const sonNo = await page.evaluate(() => { let m = 0; for (const a of document.querySelectorAll('a[href]')) { const x = (a.getAttribute('href') || '').match(/[?&](?:page|sayfa|p|pg)=(\d{1,4})\b/i); if (x) m = Math.max(m, +x[1]); } return m; }).catch(() => 0);
    if (sonNo > sonSayfa) sonSayfa = sonNo;
    okunanSayfa++;
    ilerle(okunanSayfa, sonSayfa || null);
    let yeni = 0;
    for (const u of bulunan) {
      const fiyat = fiyatCoz(u.fiyatMetin.split('|').map(fiyatCoz).filter(Boolean).sort((a, b) => a - b)[0]);
      if (!fiyat) continue;
      const anahtar = u.link || u.ad;
      if (gorulen.has(anahtar)) continue;
      gorulen.add(anahtar);
      yeni++;
      urunler.push({ ad: u.ad.slice(0, 200), fiyat, eskiFiyat: fiyatCoz(u.eskiMetin), link: u.link, resim: u.resim });
    }
    return yeni;
  }

  try {
    const page = await context.newPage();
    // Ana sayfa verildiyse sitenin tamamı taranır
    if (!sadeceIlkSayfa && adresler.length === 1 && anaSayfaMi(adresler[0])) {
      const bulunan = await tumSiteAdresleri(page, adresler[0], firma.secici || {});
      adresler.splice(0, 1, ...bulunan);
      enCok = Math.max(enCok, 200);
      console.log('  Tüm site: ' + (bulunan.length === 1 ? bulunan[0] : bulunan.length + ' kategori sayfası'));
    }
    for (const baslangic of adresler) {
      // 1. sayfa
      await page.goto(baslangic, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(800);
      if (firma.girisGerekli && (await sifreAlaniVarMi(page)) && urunler.length === 0) {
        const sayfadan = await page.evaluate(sayfadanUrunler, firma.secici || {});
        if (!sayfadan.length) return { ok: false, oturumDustu: true, mesaj: 'Oturum kapalı: liste sayfası giriş istiyor.', urunler: [] };
      }
      await sayfaOku(page, baslangic);
      if (sadeceIlkSayfa) break;
      const ikinci = await sonrakiSayfa(page, firma.secici || {});
      if (!ikinci) continue;
      const kalip = sayfaKalibi(ikinci);

      if (kalip) {
        // Numaralı sayfalar: aynı anda birkaç sekme; boş ya da tekrar eden sayfa gelince durur
        let siradaki = 2, son = enCok;
        const isci = async () => {
          const p = await context.newPage();
          try {
            while (siradaki <= son) {
              const n = siradaki++;
              let yeni = 0;
              try { yeni = await sayfaOku(p, kalip(n)); } catch { try { yeni = await sayfaOku(p, kalip(n)); } catch {} }
              if (yeni === 0 && n < son) son = n; // bu sayfada yeni ürün yok: liste bitti
            }
          } finally { await p.close().catch(() => {}); }
        };
        await Promise.all(Array.from({ length: ES_ZAMANLI }, isci));
      } else {
        // Numarasız: "sonraki" bağlantısını tek tek izle
        let adres = ikinci;
        const ziyaret = new Set([baslangic]);
        for (let sayfa = 1; adres && sayfa < enCok; sayfa++) {
          if (ziyaret.has(adres)) break;
          ziyaret.add(adres);
          await sayfaOku(page, adres);
          adres = await sonrakiSayfa(page, firma.secici || {});
        }
      }
    }
    if (firma.girisGerekli) firma.oturum = await context.storageState().catch(() => firma.oturum);
    if (!urunler.length) return { ok: false, mesaj: 'Sayfada ürün bulunamadı. Seçicileri kontrol edin.', urunler };
    return { ok: true, mesaj: urunler.length + ' ürün çekildi.', urunler };
  } catch (e) {
    return { ok: false, mesaj: 'Tarama hatası: ' + e.message.split('\n')[0], urunler };
  } finally {
    await tarayici.close().catch(() => {});
  }
}

module.exports = { sayfadanUrunler, menuKategorileri, TUM_URUN_YOLLARI, fiyatCoz, otomatikGiris, firmaTara };
