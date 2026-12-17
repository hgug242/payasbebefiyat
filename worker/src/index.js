// payasbebefiyat — Cloudflare Worker: panel API'si, robot API'si, logo dosyaları
// Veriler D1'de (env.DB). Panel dosyaları public/ klasöründen (env.ASSETS) gelir.
import { FIRMA_LISTESI, yeniFirma } from './firmalar.js';
import { ozetHesapla, urunDetayHesapla } from './ozet.js';
import { robotDogrula } from './robot-kimlik.js';
import { semaHazirla } from './sema.js';
import GOMULU from './gomulu.js';

// ---------------- Yardımcılar ----------------
const json = (veri, durum = 200, basliklar = {}) =>
  new Response(JSON.stringify(veri), { status: durum, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...basliklar } });
const hata = (mesaj, durum = 400, ek = {}) => json({ mesaj, ...ek }, durum);
const simdi = () => new Date().toISOString();
const yeniId = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const b64coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const TL = (n) => (n == null ? '-' : Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' ₺');

async function ayarAl(env, anahtar, varsayilan = null) {
  const r = await env.DB.prepare('SELECT deger FROM ayarlar WHERE anahtar = ?').bind(anahtar).first();
  return r ? JSON.parse(r.deger) : varsayilan;
}
async function ayarYaz(env, anahtar, deger) {
  await env.DB.prepare('INSERT INTO ayarlar (anahtar, deger) VALUES (?, ?) ON CONFLICT(anahtar) DO UPDATE SET deger = excluded.deger')
    .bind(anahtar, JSON.stringify(deger)).run();
}
const VARSAYILAN_AYARLAR = { selamAdi: 'Gökhan Bey', taramaSaatleri: ['09:00', '13:00', '17:00'], yakinEsigiYuzde: 5, logoAdresi: 'https://i.hizliresim.com/2r7kfdj.png' };
async function panelAyarlari(env) {
  return { ...VARSAYILAN_AYARLAR, ...(await ayarAl(env, 'panel', {})) };
}

// Gizli anahtar: ilk kullanımda üretilip D1'de saklanır
async function gizliAnahtar(env, ad) {
  let k = await ayarAl(env, ad);
  if (!k) {
    k = b64(crypto.getRandomValues(new Uint8Array(32)));
    await ayarYaz(env, ad, k);
  }
  return b64coz(k);
}

// ---------------- Şifreleme (firma şifreleri ve oturumları) ----------------
async function aesAnahtar(env) {
  return crypto.subtle.importKey('raw', await gizliAnahtar(env, 'sifreleme_anahtari'), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function sifrele(env, metin) {
  if (!metin) return '';
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const s = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesAnahtar(env), new TextEncoder().encode(metin));
  return b64(iv) + '.' + b64(s);
}
async function coz(env, paket) {
  if (!paket) return '';
  try {
    const [iv, s] = paket.split('.');
    const d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64coz(iv) }, await aesAnahtar(env), b64coz(s));
    return new TextDecoder().decode(d);
  } catch { return ''; }
}

// ---------------- Panel şifresi ----------------
async function sifreOzeti(sifre, tuz) {
  const anahtar = await crypto.subtle.importKey('raw', new TextEncoder().encode(sifre), 'PBKDF2', false, ['deriveBits']);
  const bit = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: 100000 }, anahtar, 256);
  return b64(bit);
}
async function hmac(env, metin) {
  const k = await crypto.subtle.importKey('raw', await gizliAnahtar(env, 'imza_anahtari'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(metin))).replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
}
async function cerezGecerli(env, req) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)pbf=([^;]+)/);
  if (!m) return false;
  const [bitis, imza] = m[1].split('.');
  return Number(bitis) > Date.now() && imza === (await hmac(env, bitis));
}
async function cerezOlustur(env) {
  const bitis = String(Date.now() + 365 * 864e5);
  return `pbf=${bitis}.${await hmac(env, bitis)}; Path=/; Max-Age=${365 * 86400}; HttpOnly; Secure; SameSite=None`;
}

// ---------------- Firmalar ----------------
async function firmalariYukle(env) {
  let { results } = await env.DB.prepare('SELECT id, veri FROM firmalar ORDER BY sira').all();
  if (!results.length) {
    const stm = FIRMA_LISTESI.map(([ad, adres, bizim, site], i) => {
      const f = yeniFirma({ ad, adres, bizim: !!bizim, siteAdresi: site || '', girisGerekli: !bizim, durum: bizim ? 'bagli' : 'bekliyor', listeAdresleri: site ? [site] : [] }, yeniId());
      return env.DB.prepare('INSERT INTO firmalar (id, sira, veri) VALUES (?, ?, ?)').bind(f.id, i, JSON.stringify(f));
    });
    await env.DB.batch(stm);
    ({ results } = await env.DB.prepare('SELECT id, veri FROM firmalar ORDER BY sira').all());
  }
  const liste = results.map((r) => JSON.parse(r.veri));
  // payasbebe.com: bayi fiyatları üye girişiyle görünür; tüm ürünler sayfası
  const biz = liste.find((f) => f.bizim);
  if (biz && !biz.girisAdresi) {
    biz.girisAdresi = 'https://www.payasbebe.com/Uye/giris';
    if (!biz.listeAdresleri.length || biz.listeAdresleri[0] === 'https://www.payasbebe.com') biz.listeAdresleri = ['https://www.payasbebe.com/urunler/all?siralama=kayitz'];
    biz.maxSayfa = Math.max(biz.maxSayfa || 0, 200);
    await env.DB.prepare('UPDATE firmalar SET veri = ? WHERE id = ?').bind(JSON.stringify(biz), biz.id).run();
  }
  return liste;
}
async function firmaAl(env, id) {
  const r = await env.DB.prepare('SELECT veri FROM firmalar WHERE id = ?').bind(id).first();
  return r ? JSON.parse(r.veri) : null;
}
async function firmaKaydet(env, f) {
  await env.DB.prepare('UPDATE firmalar SET veri = ? WHERE id = ?').bind(JSON.stringify(f), f.id).run();
}
const disari = (f) => {
  const { sifre, oturum, ...kalan } = f;
  return { ...kalan, sifreKayitli: !!sifre };
};
async function ayarUygula(env, f, b) {
  for (const k of ['ad', 'adres', 'siteAdresi', 'girisAdresi', 'kullanici']) if (typeof b[k] === 'string') f[k] = b[k].trim();
  if (typeof b.aktif === 'boolean') f.aktif = b.aktif;
  if (b.maxSayfa) f.maxSayfa = Math.max(1, Math.min(200, Number(b.maxSayfa) || 30));
  if (Array.isArray(b.listeAdresleri)) f.listeAdresleri = b.listeAdresleri.map((s) => String(s).trim()).filter(Boolean);
  if (b.secici) f.secici = { ...f.secici, ...b.secici };
  if (b.girisSecici) f.girisSecici = { ...f.girisSecici, ...b.girisSecici };
  if (typeof b.sifre === 'string' && b.sifre) f.sifre = await sifrele(env, b.sifre);
  if (!f.listeAdresleri.length && f.siteAdresi) f.listeAdresleri = [f.siteAdresi];
}

// ---------------- Bildirim ----------------
function bildirimStm(env, b) {
  return env.DB.prepare('INSERT INTO bildirimler (id, tarih, okundu, seviye, tur, firma_id, firma_ad, bizim_urun_id, rakip_urun_id, baslik, metin) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(yeniId(), simdi(), b.seviye || 'bilgi', b.tur || '', b.firmaId || null, b.firmaAd || null, b.bizimUrunId || null, b.rakipUrunId || null, b.baslik, b.metin);
}

// ---------------- Robotun gönderdiği tarama sonucunu işle ----------------
async function taramaSonucuIsle(env, govde) {
  const f = await firmaAl(env, govde.firmaId);
  if (!f) return hata('Firma yok', 404);
  const zaman = simdi();
  const ayar = await panelAyarlari(env);
  const stm = [];
  if (govde.oturum) f.oturum = await sifrele(env, JSON.stringify(govde.oturum));
  if (govde.girisYapildi) f.sonGiris = zaman;
  stm.push(env.DB.prepare('INSERT INTO taramalar (id, firma_id, tarih, ok, mesaj, urun_sayisi) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(yeniId(), f.id, zaman, govde.ok ? 1 : 0, govde.mesaj || '', (govde.urunler || []).length));

  if (govde.oturumDustu) {
    if (f.durum !== 'dustu') stm.push(bildirimStm(env, { tur: 'oturum', seviye: 'uyari', firmaId: f.id, firmaAd: f.ad, baslik: `${f.ad} oturumu kapandı`, metin: 'Fiyatlar güncellenemiyor. Rakip Firmalar ekranından giriş bilgilerini kontrol edin.' }));
    f.durum = 'dustu'; f.mesaj = govde.mesaj;
    stm.push(env.DB.prepare('UPDATE firmalar SET veri = ? WHERE id = ?').bind(JSON.stringify(f), f.id));
    await env.DB.batch(stm);
    return json({ ok: true });
  }
  if (!govde.ok) {
    f.durum = f.urunSayisi ? f.durum : 'hata'; f.mesaj = govde.mesaj;
    stm.push(env.DB.prepare('UPDATE firmalar SET veri = ? WHERE id = ?').bind(JSON.stringify(f), f.id));
    await env.DB.batch(stm);
    return json({ ok: true });
  }

  // Mevcut ürünlerle karşılaştır: yalnız değişenler yazılır (D1 yazma sınırı için)
  const { results: mevcutlar } = await env.DB.prepare('SELECT id, anahtar, ad, fiyat, aktif, resim FROM urunler WHERE firma_id = ?').bind(f.id).all();
  const harita = new Map(mevcutlar.map((u) => [u.anahtar, u]));
  const ilkTarama = !mevcutlar.length;
  const gorulen = new Set();
  const degisimler = []; // { urunId, ad, eski, yeni, ilk, eskiFiyat }
  for (const g of govde.urunler) {
    const anahtar = (g.link || g.ad).slice(0, 500);
    if (gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    const u = harita.get(anahtar);
    if (!u) {
      const id = yeniId();
      stm.push(env.DB.prepare('INSERT INTO urunler (id, firma_id, anahtar, ad, link, resim, fiyat, eski_fiyat, aktif, ilk_gorulme, son_degisim) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
        .bind(id, f.id, anahtar, g.ad, g.link || '', g.resim || '', g.fiyat, g.eskiFiyat || null, zaman, zaman));
      stm.push(env.DB.prepare('INSERT INTO gecmis (urun_id, fiyat, tarih) VALUES (?, ?, ?)').bind(id, g.fiyat, zaman));
      degisimler.push({ urunId: id, ilk: true, yeni: g.fiyat, eskiFiyat: g.eskiFiyat });
      continue;
    }
    if (u.fiyat !== g.fiyat) {
      stm.push(env.DB.prepare('UPDATE urunler SET fiyat = ?, onceki_fiyat = ?, eski_fiyat = ?, son_degisim = ?, aktif = 1, ad = ?, resim = ? WHERE id = ?')
        .bind(g.fiyat, u.fiyat, g.eskiFiyat || null, zaman, g.ad, g.resim || u.resim || '', u.id));
      stm.push(env.DB.prepare('INSERT INTO gecmis (urun_id, fiyat, tarih) VALUES (?, ?, ?)').bind(u.id, g.fiyat, zaman));
      degisimler.push({ urunId: u.id, ilk: false, eski: u.fiyat, yeni: g.fiyat });
    } else if (!u.aktif || u.ad !== g.ad || (g.resim && u.resim !== g.resim)) {
      stm.push(env.DB.prepare('UPDATE urunler SET aktif = 1, ad = ?, resim = ? WHERE id = ?').bind(g.ad, g.resim || u.resim || '', u.id));
    }
  }
  for (const u of mevcutlar) if (u.aktif && !gorulen.has(u.anahtar)) stm.push(env.DB.prepare('UPDATE urunler SET aktif = 0 WHERE id = ?').bind(u.id));

  // Bildirimler: yalnız bizimle eşleşmiş rakip ürünlerin fiyat hareketleri
  if (!f.bizim && !ilkTarama && degisimler.length) {
    const ilgili = degisimler.map((d) => d.urunId);
    const eslesmeler = [];
    for (let i = 0; i < ilgili.length; i += 90) {
      const parca = ilgili.slice(i, i + 90);
      const { results } = await env.DB.prepare(`SELECT e.rakip_id, b.id AS bizim_id, b.ad AS bizim_ad, b.fiyat AS bizim_fiyat FROM eslesmeler e JOIN urunler b ON b.id = e.bizim_id WHERE e.durum = 'onayli' AND e.rakip_id IN (${parca.map(() => '?').join(',')})`).bind(...parca).all();
      eslesmeler.push(...results);
    }
    for (const d of degisimler) {
      for (const e of eslesmeler.filter((x) => x.rakip_id === d.urunId)) {
        const ucuz = d.yeni < e.bizim_fiyat;
        const fark = Math.round((e.bizim_fiyat - d.yeni) * 100) / 100;
        const yuzde = e.bizim_fiyat ? Math.round((fark / e.bizim_fiyat) * 100) : 0;
        if (d.ilk) continue;
        if (d.yeni < d.eski) {
          const dusus = Math.round(((d.eski - d.yeni) / d.eski) * 100);
          stm.push(bildirimStm(env, {
            tur: 'indirim', seviye: ucuz && yuzde > ayar.yakinEsigiYuzde ? 'kritik' : ucuz ? 'uyari' : 'bilgi',
            firmaId: f.id, firmaAd: f.ad, bizimUrunId: e.bizim_id, rakipUrunId: d.urunId,
            baslik: `${f.ad} indirim yaptı (%${dusus})`,
            metin: `${e.bizim_ad}: ${TL(d.eski)} → ${TL(d.yeni)}. Bizde ${TL(e.bizim_fiyat)}${ucuz ? `, ${TL(fark)} bizden ucuz` : ''}.`
          }));
        } else {
          stm.push(bildirimStm(env, {
            tur: 'zam', seviye: 'bilgi', firmaId: f.id, firmaAd: f.ad, bizimUrunId: e.bizim_id, rakipUrunId: d.urunId,
            baslik: `${f.ad} fiyat artırdı`, metin: `${e.bizim_ad}: ${TL(d.eski)} → ${TL(d.yeni)}. Bizde ${TL(e.bizim_fiyat)}.`
          }));
        }
      }
    }
  }

  f.durum = 'bagli';
  f.mesaj = govde.mesaj || '';
  f.sonTarama = zaman;
  f.urunSayisi = gorulen.size;
  if (ilkTarama) f.ilkTaramaBildirimi = true; // eşleştirme bitince özet bildirimi gönderilecek
  stm.push(env.DB.prepare('UPDATE firmalar SET veri = ? WHERE id = ?').bind(JSON.stringify(f), f.id));
  for (let i = 0; i < stm.length; i += 200) await env.DB.batch(stm.slice(i, i + 200));
  return json({ ok: true, yeni: degisimler.filter((d) => d.ilk).length, degisen: degisimler.filter((d) => !d.ilk).length });
}

// Robot eşleştirmeyi bitirince: yeni eşleşmeleri yaz, ilk kez bağlanan firmalar için özet bildirimi
async function eslesmeleriKaydet(env, govde) {
  const zaman = simdi();
  if (govde.sifirla) {
    await env.DB.prepare("DELETE FROM eslesmeler WHERE kaynak = 'otomatik'").run();
    await ayarYaz(env, 'eslestirme_surumu', govde.surum);
  }
  const stm = (govde.yeni || []).map((e) =>
    env.DB.prepare("INSERT INTO eslesmeler (id, bizim_id, rakip_id, firma_id, skor, durum, kaynak, tarih) VALUES (?, ?, ?, ?, ?, 'onayli', 'otomatik', ?)")
      .bind(yeniId(), e.bizimId, e.rakipId, e.firmaId, e.skor, zaman));
  for (let i = 0; i < stm.length; i += 200) await env.DB.batch(stm.slice(i, i + 200));

  const firmalar = await firmalariYukle(env);
  const bildirim = [];
  for (const f of firmalar.filter((x) => x.ilkTaramaBildirimi)) {
    delete f.ilkTaramaBildirimi;
    if (!f.bizim) {
      const r = await env.DB.prepare("SELECT COUNT(*) AS n, SUM(CASE WHEN r.fiyat < b.fiyat THEN 1 ELSE 0 END) AS ucuz FROM eslesmeler e JOIN urunler r ON r.id = e.rakip_id JOIN urunler b ON b.id = e.bizim_id WHERE e.firma_id = ? AND e.durum = 'onayli'").bind(f.id).first();
      bildirim.push(bildirimStm(env, {
        tur: 'baglandi', seviye: r.ucuz ? 'uyari' : 'bilgi', firmaId: f.id, firmaAd: f.ad, baslik: `${f.ad} bağlandı`,
        metin: `${f.urunSayisi} ürün çekildi, ${r.n} ürün bizimkilerle eşleşti.${r.ucuz ? ` ${r.ucuz} üründe bizden ucuz.` : ''}`
      }));
    }
    bildirim.push(env.DB.prepare('UPDATE firmalar SET veri = ? WHERE id = ?').bind(JSON.stringify(f), f.id));
  }
  if (bildirim.length) await env.DB.batch(bildirim);
  await ayarYaz(env, 'son_robot', { tarih: zaman, ozet: govde.ozet || null });
  return json({ ok: true, eklenen: stm.length });
}

// ---------------- Yönlendirici ----------------
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const yol = url.pathname;
    const yontem = req.method;
    const govde = async () => { try { return await req.json(); } catch { return {}; } };

    try {
      if (yol.startsWith('/api/') || yol.startsWith('/robot/') || yol.startsWith('/marka/')) await semaHazirla(env);
      // Logo ve ikonlar (robot üretip yükler)
      if (yol.startsWith('/marka/')) {
        const d = await env.DB.prepare('SELECT tip, veri FROM dosyalar WHERE ad = ?').bind(yol.slice(7)).first();
        if (!d) return new Response('Yok', { status: 404 });
        return new Response(new Uint8Array(d.veri), { headers: { 'content-type': d.tip, 'cache-control': 'public, max-age=3600' } });
      }

      // ---------- Robot (GitHub Actions) ----------
      if (yol.startsWith('/robot/')) {
        const kim = await robotDogrula(req, env);
        if (!kim.ok) return hata('Robot doğrulanamadı: ' + kim.mesaj, 401);
        if (yol === '/robot/baslat' && yontem === 'GET') {
          const firmalar = await firmalariYukle(env);
          const cikis = [];
          for (const f of firmalar) {
            cikis.push({ ...f, sifre: await coz(env, f.sifre), oturum: f.oturum ? JSON.parse((await coz(env, f.oturum)) || 'null') : null });
          }
          return json({ firmalar: cikis, ayarlar: await panelAyarlari(env) });
        }
        if (yol === '/robot/firma' && yontem === 'POST') return taramaSonucuIsle(env, await govde());
        if (yol === '/robot/ilerleme' && yontem === 'POST') {
          const b = await govde();
          await ayarYaz(env, 'robot_ilerleme', JSON.stringify({ yuzde: Math.max(0, Math.min(100, Math.round(Number(b.yuzde) || 0))), metin: String(b.metin || '').slice(0, 300), zaman: simdi() }));
          return json({ ok: true });
        }
        if (yol === '/robot/eslestirme' && yontem === 'GET') {
          const { results: urunler } = await env.DB.prepare('SELECT id, firma_id AS firmaId, ad, resim, fiyat FROM urunler WHERE aktif = 1').all();
          const { results: eslesmeler } = await env.DB.prepare('SELECT bizim_id AS bizimId, rakip_id AS rakipId, firma_id AS firmaId, durum, kaynak FROM eslesmeler').all();
          return json({ urunler, eslesmeler, surum: await ayarAl(env, 'eslestirme_surumu', 1) });
        }
        if (yol === '/robot/eslesmeler' && yontem === 'POST') return eslesmeleriKaydet(env, await govde());
        if (yol === '/robot/dosya' && yontem === 'POST') {
          const b = await govde();
          await env.DB.prepare('INSERT INTO dosyalar (ad, tip, veri) VALUES (?, ?, ?) ON CONFLICT(ad) DO UPDATE SET tip = excluded.tip, veri = excluded.veri')
            .bind(b.ad, b.tip, b64coz(b.veri)).run();
          return json({ ok: true });
        }
        if (yol === '/robot/ornek-eslesmeler' && yontem === 'GET') {
          const { results } = await env.DB.prepare("SELECT b.ad AS bizim, r.ad AS rakip, e.skor, f.veri AS fveri FROM eslesmeler e JOIN urunler b ON b.id = e.bizim_id JOIN urunler r ON r.id = e.rakip_id JOIN firmalar f ON f.id = e.firma_id WHERE e.durum = 'onayli' ORDER BY RANDOM() LIMIT 60").all();
          return json(results.map((x) => ({ bizim: x.bizim, rakip: x.rakip, skor: x.skor, firma: JSON.parse(x.fveri).ad })));
        }
        return hata('Bilinmeyen robot isteği', 404);
      }

      // ---------- Panel girişi ----------
      if (yol === '/api/oturum') {
        const kurulu = !!(await ayarAl(env, 'panel_sifre'));
        return json({ kurulu, girisli: kurulu && (await cerezGecerli(env, req)) });
      }
      if (yol === '/api/sifre-belirle' && yontem === 'POST') {
        if (await ayarAl(env, 'panel_sifre')) return hata('Şifre zaten belirlenmiş', 403);
        const { sifre } = await govde();
        if (!sifre || String(sifre).length < 4) return hata('Şifre en az 4 karakter olmalı');
        const tuz = crypto.getRandomValues(new Uint8Array(16));
        await ayarYaz(env, 'panel_sifre', { tuz: b64(tuz), ozet: await sifreOzeti(String(sifre), tuz) });
        return json({ ok: true }, 200, { 'set-cookie': await cerezOlustur(env) });
      }
      if (yol === '/api/giris' && yontem === 'POST') {
        const kayit = await ayarAl(env, 'panel_sifre');
        const { sifre } = await govde();
        if (kayit && (await sifreOzeti(String(sifre || ''), b64coz(kayit.tuz))) === kayit.ozet) {
          return json({ ok: true }, 200, { 'set-cookie': await cerezOlustur(env) });
        }
        await new Promise((r) => setTimeout(r, 800));
        return hata('Şifre yanlış', 401);
      }

      if (yol.startsWith('/api/')) {
        if (!(await cerezGecerli(env, req))) return hata('Giriş gerekli', 401, { giris: true });
        return await panelApi(req, env, yol, yontem, govde, url);
      }

      if (env.ASSETS) return env.ASSETS.fetch(req);
      // Tek dosyalık kurulumda panel dosyaları kodun içine gömülüdür (gomulu.js)
      const dosya = GOMULU[yol === '/' ? '/index.html' : yol] || GOMULU['/index.html'];
      return new Response(dosya.icerik, { headers: { 'content-type': dosya.tip, 'cache-control': yol === '/sw.js' ? 'no-cache' : 'public, max-age=300' } });
    } catch (e) {
      console.error(e);
      return hata('Sunucu hatası: ' + e.message, 500);
    }
  }
};

async function panelApi(req, env, yol, yontem, govde, url) {
  let m;
  if (yol === '/api/ozet') {
    const [firmalar, ayar] = await Promise.all([firmalariYukle(env), panelAyarlari(env)]);
    const { results: urunler } = await env.DB.prepare('SELECT id, firma_id, ad, link, fiyat, aktif FROM urunler WHERE aktif = 1').all();
    const { results: eslesmeler } = await env.DB.prepare("SELECT bizim_id, rakip_id, firma_id FROM eslesmeler WHERE durum = 'onayli'").all();
    // Giriş çerezini tazele (eklentinin de kullanabilmesi için)
    return json(ozetHesapla({ firmalar, urunler, eslesmeler, ayar }), 200, { 'set-cookie': await cerezOlustur(env) });
  }
  if ((m = yol.match(/^\/api\/urun\/(\w+)$/))) {
    const bu = await env.DB.prepare('SELECT * FROM urunler WHERE id = ?').bind(m[1]).first();
    if (!bu) return hata('Ürün bulunamadı', 404);
    const firmalar = await firmalariYukle(env);
    const { results: es } = await env.DB.prepare("SELECT e.id AS eslesme_id, e.skor, e.durum, e.kaynak, r.* FROM eslesmeler e JOIN urunler r ON r.id = e.rakip_id WHERE e.bizim_id = ? AND e.durum = 'onayli'").bind(bu.id).all();
    const { results: gecmis } = await env.DB.prepare('SELECT fiyat, tarih FROM gecmis WHERE urun_id = ? ORDER BY tarih DESC LIMIT 30').bind(bu.id).all();
    return json(urunDetayHesapla({ bu, eslesmeler: es, firmalar, gecmis: gecmis.reverse(), ayar: await panelAyarlari(env) }));
  }

  // Firmalar
  if (yol === '/api/firmalar' && yontem === 'GET') return json((await firmalariYukle(env)).map(disari));
  if (yol === '/api/firmalar' && yontem === 'POST') {
    const b = await govde();
    const ad = String(b.ad || '').trim();
    if (!ad) return hata('Firma adı gerekli');
    await firmalariYukle(env);
    const f = yeniFirma({ ad, adres: b.adres || '' }, yeniId());
    await ayarUygula(env, f, b);
    const sira = (await env.DB.prepare('SELECT MAX(sira) AS s FROM firmalar').first()).s + 1;
    await env.DB.prepare('INSERT INTO firmalar (id, sira, veri) VALUES (?, ?, ?)').bind(f.id, sira, JSON.stringify(f)).run();
    return json(disari(f));
  }
  if ((m = yol.match(/^\/api\/firmalar\/(\w+)$/))) {
    const f = await firmaAl(env, m[1]);
    if (!f) return hata('Firma yok', 404);
    if (yontem === 'PUT') {
      const b = await govde();
      const eskiGiris = [f.girisAdresi, f.kullanici, f.sifre].join('|');
      await ayarUygula(env, f, b);
      // Giriş bilgisi değiştiyse eski oturum silinir, robot yeniden giriş yapar
      if (eskiGiris !== [f.girisAdresi, f.kullanici, f.sifre].join('|')) { f.oturum = null; if (f.kullanici) { f.durum = 'sirada'; f.mesaj = 'Bir sonraki taramada giriş yapılacak.'; } }
      if (b.girisIstegi) { f.durum = 'sirada'; f.mesaj = 'Bir sonraki taramada giriş yapılacak.'; }
      await firmaKaydet(env, f);
      // Giriş istendiyse robot hemen bu firma için çalıştırılır (17:00'yi beklemeden)
      const tarama = f.durum === 'sirada' && !f.bizim ? await taramaTetikle(env, f.ad) : null;
      if (tarama && tarama.ok) { f.mesaj = 'Robot giriş yapıp fiyatları çekiyor…'; await firmaKaydet(env, f); }
      return json({ ...disari(f), tarama });
    }
    if (yontem === 'DELETE') {
      if (f.bizim) return hata('Kendi firmamız silinemez');
      await env.DB.batch([
        env.DB.prepare('DELETE FROM gecmis WHERE urun_id IN (SELECT id FROM urunler WHERE firma_id = ?)').bind(f.id),
        env.DB.prepare('DELETE FROM eslesmeler WHERE firma_id = ?').bind(f.id),
        env.DB.prepare('DELETE FROM urunler WHERE firma_id = ?').bind(f.id),
        env.DB.prepare('DELETE FROM firmalar WHERE id = ?').bind(f.id)
      ]);
      return json({ ok: true });
    }
  }
  // Chrome eklentisi: kullanıcı siteye kendisi girer, açık oturum buraya gönderilir
  if ((m = yol.match(/^\/api\/firmalar\/(\w+)\/oturum$/)) && yontem === 'POST') {
    const f = await firmaAl(env, m[1]);
    if (!f) return hata('Firma yok', 404);
    const b = await govde();
    const oturum = b.oturum;
    if (!oturum || !Array.isArray(oturum.cookies)) return hata('Oturum bilgisi yok');
    const metin = JSON.stringify({ cookies: oturum.cookies.slice(0, 300), origins: (oturum.origins || []).slice(0, 3) });
    if (metin.length > 300000) return hata('Oturum bilgisi çok büyük');
    f.oturum = await sifrele(env, metin);
    f.girisGerekli = true;
    f.durum = 'bagli';
    f.mesaj = 'Tarayıcıdan elle giriş yapıldı.';
    f.tarayan = 'eklenti';
    f.sonGiris = simdi();
    try {
      const u = new URL(b.sayfa);
      if (!f.siteAdresi) f.siteAdresi = u.origin;
      if (b.listeyeEkle && !f.listeAdresleri.includes(u.href)) f.listeAdresleri = [...f.listeAdresleri.filter((x) => x !== f.siteAdresi || f.listeAdresleri.length > 1), u.href];
    } catch {}
    await firmaKaydet(env, f);
    return json({ ok: true, firma: disari(f), eklentiTarar: true });
  }
  if ((m = yol.match(/^\/api\/firmalar\/(\w+)\/eklenti-tarama$/)) && yontem === 'POST') {
    const b = await govde();
    const f = await firmaAl(env, m[1]);
    if (!f || f.bizim) return hata('Firma yok', 404);
    const urunler = (Array.isArray(b.urunler) ? b.urunler : []).slice(0, 20000)
      .filter((u) => u && typeof u.ad === 'string' && Number(u.fiyat) > 0)
      .map((u) => ({ ad: u.ad.slice(0, 200), fiyat: Number(u.fiyat), eskiFiyat: Number(u.eskiFiyat) || null, link: String(u.link || '').slice(0, 500), resim: String(u.resim || '').slice(0, 500) }));
    // Eklenti başarıyla taradıysa bundan sonra robot bu firmayı taramaz (başarısızsa robot devam eder)
    if (b.ok && urunler.length && f.tarayan !== 'eklenti') { f.tarayan = 'eklenti'; await firmaKaydet(env, f); }
    return taramaSonucuIsle(env, { firmaId: f.id, ok: !!b.ok && urunler.length > 0, oturumDustu: !!b.oturumDustu, mesaj: String(b.mesaj || '').slice(0, 300), urunler });
  }
  if ((m = yol.match(/^\/api\/firmalar\/(\w+)\/urunler$/))) {
    const q = '%' + (url.searchParams.get('q') || '') + '%';
    const { results } = await env.DB.prepare('SELECT id, ad, fiyat, link FROM urunler WHERE firma_id = ? AND aktif = 1 AND ad LIKE ? LIMIT 50').bind(m[1], q).all();
    return json(results);
  }

  // Eşleşmeler
  if ((m = yol.match(/^\/api\/eslesme\/(\w+)$/)) && yontem === 'POST') {
    const { durum } = await govde();
    if (!['onayli', 'red'].includes(durum)) return hata('Geçersiz');
    await env.DB.prepare('UPDATE eslesmeler SET durum = ? WHERE id = ?').bind(durum, m[1]).run();
    return json({ ok: true });
  }
  if (yol === '/api/eslesme' && yontem === 'POST') {
    const { bizimUrunId, rakipUrunId } = await govde();
    const r = await env.DB.prepare('SELECT firma_id FROM urunler WHERE id = ?').bind(rakipUrunId).first();
    if (!r) return hata('Ürün bulunamadı');
    await env.DB.batch([
      env.DB.prepare("UPDATE eslesmeler SET durum = 'red' WHERE bizim_id = ? AND firma_id = ? AND durum = 'onayli'").bind(bizimUrunId, r.firma_id),
      env.DB.prepare("INSERT INTO eslesmeler (id, bizim_id, rakip_id, firma_id, skor, durum, kaynak, tarih) VALUES (?, ?, ?, ?, 1, 'onayli', 'elle', ?)").bind(yeniId(), bizimUrunId, rakipUrunId, r.firma_id, simdi())
    ]);
    return json({ ok: true });
  }

  // Bizim fiyatlar: Excel'den yapıştırma (Ürün adı ; Fiyat)
  if (yol === '/api/bizim-fiyatlar' && yontem === 'POST') {
    const { metin } = await govde();
    const biz = (await firmalariYukle(env)).find((f) => f.bizim);
    const satirlar = String(metin || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const urunler = [];
    for (const s of satirlar) {
      const [ad, fiyatM, link] = s.split(/;|\t/).map((x) => (x || '').trim());
      const fiyat = fiyatCoz(fiyatM);
      if (ad && fiyat) urunler.push({ ad, fiyat, link: link || '' });
    }
    // Elle yüklenen fiyatlar ürün adını anahtar olarak kullanır
    const zaman = simdi();
    const stm = [];
    for (const u of urunler) {
      const anahtar = u.link || u.ad;
      const var_ = await env.DB.prepare('SELECT id, fiyat FROM urunler WHERE firma_id = ? AND anahtar = ?').bind(biz.id, anahtar).first();
      if (!var_) {
        const id = yeniId();
        stm.push(env.DB.prepare('INSERT INTO urunler (id, firma_id, anahtar, ad, link, fiyat, aktif, ilk_gorulme, son_degisim) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)').bind(id, biz.id, anahtar, u.ad, u.link, u.fiyat, zaman, zaman));
        stm.push(env.DB.prepare('INSERT INTO gecmis (urun_id, fiyat, tarih) VALUES (?, ?, ?)').bind(id, u.fiyat, zaman));
      } else if (var_.fiyat !== u.fiyat) {
        stm.push(env.DB.prepare('UPDATE urunler SET fiyat = ?, onceki_fiyat = ?, son_degisim = ?, aktif = 1 WHERE id = ?').bind(u.fiyat, var_.fiyat, zaman, var_.id));
        stm.push(env.DB.prepare('INSERT INTO gecmis (urun_id, fiyat, tarih) VALUES (?, ?, ?)').bind(var_.id, u.fiyat, zaman));
      }
    }
    for (let i = 0; i < stm.length; i += 200) await env.DB.batch(stm.slice(i, i + 200));
    return json({ ok: true, sayi: urunler.length });
  }

  // Bildirimler
  if (yol === '/api/bildirimler' && yontem === 'GET') {
    const okunmamis = (await env.DB.prepare('SELECT COUNT(*) AS n FROM bildirimler WHERE okundu = 0').first()).n;
    const sorgu = url.searchParams.get('okunmamis')
      ? 'SELECT * FROM bildirimler WHERE okundu = 0 ORDER BY tarih DESC LIMIT 200'
      : 'SELECT * FROM bildirimler ORDER BY tarih DESC LIMIT 200';
    const { results } = await env.DB.prepare(sorgu).all();
    return json({
      okunmamis,
      liste: results.map((b) => ({ id: b.id, tarih: b.tarih, okundu: !!b.okundu, seviye: b.seviye, tur: b.tur, firmaId: b.firma_id, firmaAd: b.firma_ad, bizimUrunId: b.bizim_urun_id, rakipUrunId: b.rakip_urun_id, baslik: b.baslik, metin: b.metin }))
    });
  }
  if (yol === '/api/bildirimler/okundu' && yontem === 'POST') {
    const b = await govde();
    if (b.hepsi) await env.DB.prepare('UPDATE bildirimler SET okundu = 1 WHERE okundu = 0').run();
    else if (Array.isArray(b.ids) && b.ids.length) await env.DB.prepare(`UPDATE bildirimler SET okundu = 1 WHERE id IN (${b.ids.map(() => '?').join(',')})`).bind(...b.ids.slice(0, 90)).run();
    return json({ ok: true });
  }

  // Ayarlar
  if (yol === '/api/ayarlar' && yontem === 'GET') return json({ ...(await panelAyarlari(env)), githubAnahtari: !!(await ayarAl(env, 'github_anahtari')) });
  if (yol === '/api/github-anahtari' && yontem === 'POST') {
    const { anahtar } = await govde();
    if (!anahtar) { await env.DB.prepare("DELETE FROM ayarlar WHERE anahtar = 'github_anahtari'").run(); return json({ ok: true }); }
    // Anahtarı kaydetmeden önce dene
    const r = await githubIstek(String(anahtar).trim(), env, '');
    if (!r.ok) return hata('Anahtar çalışmadı: GitHub ' + r.status + '. Depo erişimi ve "Actions: Read and write" izni olduğundan emin olun.');
    await ayarYaz(env, 'github_anahtari', await sifrele(env, String(anahtar).trim()));
    return json({ ok: true });
  }
  if (yol === '/api/tara' && yontem === 'POST') {
    const { firma } = await govde();
    const r = await taramaTetikle(env, firma || '');
    if (r.anahtarYok) return hata('Şimdi tara için Ayarlar ekranından GitHub anahtarı girilmeli.', 400, { anahtarYok: true });
    if (!r.ok) return hata(r.mesaj);
    return json(r);
  }
  if (yol === '/api/eklenti-durum' && yontem === 'POST') {
    const b = await govde();
    await ayarYaz(env, 'eklenti_durum', JSON.stringify({ calisiyor: !!b.calisiyor, metin: String(b.metin || '').slice(0, 300), yuzde: Number.isFinite(b.yuzde) ? Math.max(0, Math.min(100, Math.round(b.yuzde))) : null, zaman: simdi() }));
    return json({ ok: true });
  }
  if (yol === '/api/tara-durum') {
    const ek = JSON.parse((await ayarAl(env, 'eklenti_durum')) || 'null');
    if (ek && ek.calisiyor && Date.now() - Date.parse(ek.zaman) < 20 * 60e3) return json({ durum: 'in_progress', eklenti: true, metin: ek.metin, yuzde: ek.yuzde });
    const anahtar = await coz(env, await ayarAl(env, 'github_anahtari'));
    if (!anahtar) return json({ durum: null });
    const d = await sonCalisma(env, anahtar);
    const tetik = await ayarAl(env, 'son_tetik');
    // Az önce başlatıldıysa GitHub listeye eklemeden önce de "sırada" göster
    if (tetik && (!d || d.baslangic < tetik) && Date.now() - Date.parse(tetik) < 90e3) return json({ durum: 'queued' });
    if (d && d.durum === 'in_progress') {
      const il = JSON.parse((await ayarAl(env, 'robot_ilerleme')) || 'null');
      if (il && Date.now() - Date.parse(il.zaman) < 15 * 60e3 && il.zaman > d.baslangic) return json({ ...d, yuzde: il.yuzde, metin: il.metin });
    }
    return json(d || { durum: null });
  }
  if (yol === '/api/ayarlar' && yontem === 'PUT') {
    const b = await govde();
    const a = await ayarAl(env, 'panel', {});
    if (typeof b.selamAdi === 'string') a.selamAdi = b.selamAdi.slice(0, 60);
    if (b.yakinEsigiYuzde != null) a.yakinEsigiYuzde = Math.max(0, Number(b.yakinEsigiYuzde) || 0);
    if (typeof b.logoAdresi === 'string' && b.logoAdresi.trim()) a.logoAdresi = b.logoAdresi.trim();
    await ayarYaz(env, 'panel', a);
    return json(await panelAyarlari(env));
  }
  if (yol === '/api/durum') {
    const sonRobot = await ayarAl(env, 'son_robot');
    return json({ sonRobot, taramaSaatleri: VARSAYILAN_AYARLAR.taramaSaatleri });
  }
  if (yol === '/api/sifre-degistir' && yontem === 'POST') {
    const { eski, yeni } = await govde();
    const kayit = await ayarAl(env, 'panel_sifre');
    if (!kayit || (await sifreOzeti(String(eski || ''), b64coz(kayit.tuz))) !== kayit.ozet) return hata('Mevcut şifre yanlış', 401);
    if (!yeni || String(yeni).length < 4) return hata('Yeni şifre en az 4 karakter olmalı');
    const tuz = crypto.getRandomValues(new Uint8Array(16));
    await ayarYaz(env, 'panel_sifre', { tuz: b64(tuz), ozet: await sifreOzeti(String(yeni), tuz) });
    return json({ ok: true });
  }
  return hata('Bulunamadı', 404);
}

// GitHub: robotu "Şimdi tara" ile çalıştırmak için
async function githubIstek(anahtar, env, yol, govde) {
  return fetch('https://api.github.com/repos/' + env.ROBOT_DEPO + yol, {
    method: govde ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + anahtar, Accept: 'application/vnd.github+json', 'User-Agent': 'payasbebefiyat', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    body: govde ? JSON.stringify(govde) : undefined
  });
}
async function sonCalisma(env, anahtar) {
  const r = await githubIstek(anahtar, env, '/actions/workflows/robot.yml/runs?per_page=1');
  if (!r.ok) return null;
  const run = (await r.json()).workflow_runs?.[0];
  return run ? { durum: run.status, sonuc: run.conclusion, baslangic: run.created_at, bitis: run.updated_at } : null;
}

function fiyatCoz(metin) {
  if (metin == null) return null;
  let s = String(metin).replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}


// Robotu GitHub'da hemen çalıştırır. Robot zaten çalışıyorsa sıraya eklenir (bitince bu firma taranır).
async function taramaTetikle(env, firma) {
  const anahtar = await coz(env, await ayarAl(env, 'github_anahtari'));
  if (!anahtar) return { ok: false, anahtarYok: true, mesaj: 'GitHub anahtarı girilmemiş.' };
  const durum = await sonCalisma(env, anahtar).catch(() => null);
  const calisiyor = durum && durum.durum !== 'completed';
  if (calisiyor && !firma) return { ok: true, zatenCalisiyor: true, ...durum };
  const r = await githubIstek(anahtar, env, '/actions/workflows/robot.yml/dispatches', { ref: 'main', inputs: { firma: firma || '' } });
  if (!r.ok) return { ok: false, mesaj: 'Robot başlatılamadı: GitHub ' + r.status };
  await ayarYaz(env, 'son_tetik', simdi());
  return { ok: true, sirada: !!calisiyor };
}
