// payasbebefiyat eklentisi — arka plan.
// Rakip sitelerini SİZİN Chrome'unuzda (sizin oturumunuzla) gezer, ürün ve fiyatları panele gönderir.
// Günde 3 kez (09:00, 13:00, 17:00) kendiliğinden, ya da panelden / eklentiden "Şimdi tara" denince çalışır.
const PANEL = 'https://payasbebefiyat.ozbulutbilal3.workers.dev';
const SAATLER = [9, 13, 17];
const TUM_URUN_YOLLARI = ['/urunler/all?siralama=kayitz', '/urunler/all', '/tum-urunler', '/tum-urunler.html', '/urunler', '/magaza', '/shop', '/products'];
const BEKLE = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(yol, govde) {
  const r = await fetch(PANEL + '/api' + yol, {
    method: govde ? 'POST' : 'GET',
    credentials: 'include',
    headers: govde ? { 'Content-Type': 'application/json' } : undefined,
    body: govde ? JSON.stringify(govde) : undefined
  });
  const v = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('Panele giriş yapılmamış. Paneli bir kez açıp giriş yapın.');
  if (!r.ok) throw new Error(v.mesaj || 'Panel hatası (' + r.status + ')');
  return v;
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

let sonBildirim = 0;
async function durumYaz(metin, ek = {}) {
  await chrome.storage.local.set({ tarama: { metin, zaman: Date.now(), ...ek } });
  // Panel de "taranıyor" göstersin (en fazla 20 saniyede bir haber verilir)
  if (!ek.calisiyor || Date.now() - sonBildirim > 8000) {
    sonBildirim = Date.now();
    api('/eklenti-durum', { calisiyor: !!ek.calisiyor, metin, yuzde: ek.yuzde }).catch(() => {});
  }
}

// ---------- Sekme yönetimi: taramalar küçültülmüş ayrı bir pencerede yapılır ----------
async function pencereAc() {
  const w = await chrome.windows.create({ url: 'about:blank', state: 'minimized', focused: false });
  return { pencereId: w.id, sekmeId: w.tabs[0].id };
}
function yuklenmeBekle(sekmeId, sure = 45000) {
  return new Promise((coz) => {
    const zaman = setTimeout(() => { chrome.tabs.onUpdated.removeListener(dinle); coz(false); }, sure);
    function dinle(id, d) {
      if (id === sekmeId && d.status === 'complete') { clearTimeout(zaman); chrome.tabs.onUpdated.removeListener(dinle); coz(true); }
    }
    chrome.tabs.onUpdated.addListener(dinle);
  });
}
async function git(sekmeId, url) {
  const bekle = yuklenmeBekle(sekmeId);
  await chrome.tabs.update(sekmeId, { url });
  await bekle;
  await BEKLE(700);
}
async function oku(sekmeId, secici) {
  await chrome.scripting.executeScript({ target: { tabId: sekmeId }, files: ['sayfa-oku.js'] });
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: sekmeId }, func: (s) => globalThis.pbf.oku(s), args: [secici || {}] });
  return result;
}
// Güvenlik doğrulaması ("Bir dakika lütfen…") çıkarsa sizin tarayıcınız onu kendisi geçer; biraz bekleriz
async function okuBekleyerek(sekmeId, secici) {
  let s = await oku(sekmeId, secici);
  for (let i = 0; s.engel && i < 6; i++) { await BEKLE(3000); s = await oku(sekmeId, secici); }
  return s;
}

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
const anaSayfaMi = (a) => { try { return /^\/?(index(\.\w+)?|site\/index|anasayfa|home)?\/?$/i.test(new URL(a).pathname); } catch { return false; } };

// ---------- Bir firmanın bütün sitesini tarar ----------
async function firmaTara(f, sekmeId, ilerle = async () => {}) {
  const secici = f.secici || {};
  let adresler = (f.listeAdresleri || []).filter(Boolean);
  if (!adresler.length && f.siteAdresi) adresler = [f.siteAdresi];
  if (!adresler.length) return { ok: false, mesaj: 'Site adresi yok. Siteye girip eklentiden "Bu siteyi panele bağla" deyin.', urunler: [] };

  const urunler = [];
  const gorulen = new Set();
  const ekle = (liste) => {
    let yeni = 0;
    for (const u of liste) {
      const fiyat = fiyatCoz(u.fiyatMetin.split('|').map(fiyatCoz).filter(Boolean).sort((a, b) => a - b)[0]);
      if (!fiyat) continue;
      const anahtar = u.link || u.ad;
      if (gorulen.has(anahtar)) continue;
      gorulen.add(anahtar); yeni++;
      urunler.push({ ad: u.ad.slice(0, 200), fiyat, eskiFiyat: fiyatCoz(u.eskiMetin), link: u.link, resim: u.resim });
    }
    return yeni;
  };

  // Ana sayfa verildiyse "tüm ürünler" sayfası aranır, yoksa menüdeki kategoriler gezilir
  if (adresler.length === 1 && anaSayfaMi(adresler[0])) {
    const kok = new URL(adresler[0]).origin;
    let bulundu = null;
    for (const yol of TUM_URUN_YOLLARI) {
      await git(sekmeId, kok + yol);
      const s = await okuBekleyerek(sekmeId, secici);
      if (s.engel) return { ok: false, mesaj: 'Site güvenlik doğrulaması istiyor. Siteyi Chrome\'da bir kez açın, sonra tekrar deneyin.', urunler: [] };
      if (s.urunler.length >= 8) { bulundu = s.adres; break; }
      if (s.sifre && !s.urunler.length && yol === TUM_URUN_YOLLARI[0]) {
        // Sayfa var ama fiyat görünmüyor: oturum kapalı olabilir
      }
    }
    if (bulundu) adresler = [bulundu];
    else {
      await git(sekmeId, adresler[0]);
      const [{ result: kat }] = await chrome.scripting.executeScript({ target: { tabId: sekmeId }, func: () => globalThis.pbf ? globalThis.pbf.kategoriler() : [] }).catch(() => [{ result: [] }]);
      adresler = [adresler[0], ...(kat || [])];
    }
  }

  const enCok = Math.max(f.maxSayfa || 30, 200);
  let ilkSayfa = true;
  for (const [ai, baslangic] of adresler.entries()) {
    await ilerle(ai / adresler.length, `${f.ad}: ${urunler.length} ürün okundu`);
    await git(sekmeId, baslangic);
    let s = await okuBekleyerek(sekmeId, secici);
    if (s.engel) return { ok: false, mesaj: 'Site güvenlik doğrulaması istiyor. Siteyi Chrome\'da bir kez açın, sonra tekrar deneyin.', urunler };
    if (ilkSayfa && s.sifre && !s.urunler.length && !urunler.length) {
      return { ok: false, oturumDustu: true, mesaj: 'Oturum kapalı: siteye Chrome\'da tekrar giriş yapın.', urunler: [] };
    }
    ilkSayfa = false;
    ekle(s.urunler);
    const kalip = s.sonraki ? sayfaKalibi(s.sonraki) : null;
    let son = s.sonSayfa || null;
    const pay = (n) => (ai + Math.min(0.99, son ? n / son : n / (n + 8))) / adresler.length; // son sayfa bilinmiyorsa tahmini
    if (kalip) {
      for (let n = 2; n <= enCok; n++) {
        await git(sekmeId, kalip(n));
        const t = await okuBekleyerek(sekmeId, secici);
        if (t.sonSayfa && t.sonSayfa > (son || 0)) son = t.sonSayfa;
        if (!ekle(t.urunler)) break; // yeni ürün yok: liste bitti
        await ilerle(pay(n), `${f.ad}: ${n}${son ? '/' + son : ''}. sayfa, ${urunler.length} ürün`);
      }
    } else {
      const ziyaret = new Set([baslangic]);
      let adres = s.sonraki;
      for (let n = 2; adres && n <= enCok && !ziyaret.has(adres); n++) {
        ziyaret.add(adres);
        await git(sekmeId, adres);
        const t = await okuBekleyerek(sekmeId, secici);
        if (t.sonSayfa && t.sonSayfa > (son || 0)) son = t.sonSayfa;
        if (!ekle(t.urunler)) break;
        await ilerle(pay(n), `${f.ad}: ${n}${son ? '/' + son : ''}. sayfa, ${urunler.length} ürün`);
        adres = t.sonraki;
      }
    }
  }
  if (!urunler.length) return { ok: false, mesaj: 'Sitede fiyatlı ürün bulunamadı. Giriş yapılı olduğundan emin olun.', urunler };
  return { ok: true, mesaj: urunler.length + ' ürün çekildi (Chrome eklentisi).', urunler };
}

// ---------- Tüm firmalar ----------
async function taraHepsi(sadece) {
  const { kilit } = await chrome.storage.local.get('kilit');
  if (kilit && Date.now() - kilit < 90 * 60e3) return { ok: false, mesaj: 'Tarama zaten sürüyor.' };
  await chrome.storage.local.set({ kilit: Date.now() });
  let pencere = null;
  const ozet = [];
  try {
    const firmalar = (await api('/firmalar')).filter((f) => !f.bizim && f.aktif !== false && (!sadece || f.ad === sadece || f.id === sadece));
    const taranacak = firmalar.filter((f) => (f.listeAdresleri || []).length || f.siteAdresi);
    if (!taranacak.length) { await durumYaz('Taranacak firma yok. Rakip sitelere girip "Bu siteyi panele bağla" deyin.'); return { ok: false }; }
    pencere = await pencereAc();
    for (const [i, f] of taranacak.entries()) {
      const toplam = taranacak.length;
      const ilerle = (pay, metin) => durumYaz(`${metin} (${i + 1}/${toplam}. firma)`, { calisiyor: true, yuzde: Math.round(((i + Math.max(0, Math.min(1, pay))) / toplam) * 100) });
      await ilerle(0, `${f.ad} taranıyor`);
      let s;
      try { s = await firmaTara(f, pencere.sekmeId, ilerle); }
      catch (e) { s = { ok: false, mesaj: 'Tarama hatası: ' + e.message, urunler: [] }; }
      try { await api(`/firmalar/${f.id}/eklenti-tarama`, { ok: s.ok, mesaj: s.mesaj, urunler: s.urunler, oturumDustu: !!s.oturumDustu }); }
      catch (e) { s.mesaj += ' (panele gönderilemedi: ' + e.message + ')'; }
      ozet.push(`${f.ad}: ${s.ok ? s.urunler.length + ' ürün' : s.mesaj}`);
      await BEKLE(1500);
    }
    // Fotoğraf eşleştirmesi robotta yapılır (yalnız eşleştirme, tarama yok)
    await api('/tara', { firma: '__eslestir' }).catch(() => {});
    await durumYaz('Son tarama bitti. ' + ozet.join(' · '), { bitis: Date.now(), yuzde: 100 });
    return { ok: true, ozet };
  } catch (e) {
    await durumYaz('Tarama yapılamadı: ' + e.message, { bitis: Date.now() });
    return { ok: false, mesaj: e.message };
  } finally {
    if (pencere) await chrome.windows.remove(pencere.pencereId).catch(() => {});
    await chrome.storage.local.remove('kilit');
  }
}

// ---------- Zamanlama: 09:00, 13:00, 17:00 (bilgisayar ve Chrome açıksa) ----------
async function zamanlayiciKur() {
  await chrome.alarms.create('saat', { periodInMinutes: 10, delayInMinutes: 1 });
}
chrome.runtime.onInstalled.addListener(zamanlayiciKur);
chrome.runtime.onStartup.addListener(zamanlayiciKur);
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== 'saat') return;
  const s = new Date();
  const saat = SAATLER.find((h) => s.getHours() === h || (s.getHours() === h + 1 && s.getMinutes() < 30)); // Chrome geç açıldıysa 1,5 saat içinde yine tarar
  if (saat == null) return;
  const anahtar = s.toDateString() + ' ' + saat;
  const { sonSaat } = await chrome.storage.local.get('sonSaat');
  if (sonSaat === anahtar) return;
  await chrome.storage.local.set({ sonSaat: anahtar });
  await taraHepsi();
});

// ---------- Mesajlar: panel sayfası ve eklenti penceresi ----------
chrome.runtime.onMessage.addListener((mesaj, gonderen, cevap) => {
  if (mesaj?.tip === 'tara') {
    taraHepsi(mesaj.firma || '');
    cevap({ ok: true });
    return;
  }
  if (mesaj?.tip !== 'iki-sekme' || !gonderen.tab) return;
  (async () => {
    const [bizim, rakip] = mesaj.adresler;
    try {
      const pencere = await chrome.windows.get(gonderen.tab.windowId);
      if (pencere.type !== 'normal') throw new Error('uygulama penceresi');
      const ilk = await chrome.tabs.create({ url: bizim, index: gonderen.tab.index + 1, windowId: pencere.id, active: true });
      if (rakip) await chrome.tabs.create({ url: rakip, index: ilk.index + 1, windowId: pencere.id, active: false });
    } catch {
      await chrome.windows.create({ url: mesaj.adresler, focused: true });
    }
  })();
});
