// payasbebefiyat bağlayıcı: açık sekmedeki sitenin oturumunu (çerezler + yerel kayıtlar) panele gönderir.
const PANEL = 'https://payasbebefiyat.ozbulutbilal3.workers.dev';
const icerik = document.getElementById('icerik');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(yol, govde) {
  const r = await fetch(PANEL + '/api' + yol, {
    method: govde ? 'POST' : 'GET',
    credentials: 'include',
    headers: govde ? { 'Content-Type': 'application/json' } : undefined,
    body: govde ? JSON.stringify(govde) : undefined
  });
  const v = await r.json().catch(() => ({}));
  if (r.status === 401) { const e = new Error('giris'); e.giris = true; throw e; }
  if (!r.ok) throw new Error(v.mesaj || 'Panel hatası (' + r.status + ')');
  return v;
}

const alanAdi = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

function firmaBul(firmalar, host) {
  return firmalar.find((f) => [f.siteAdresi, f.girisAdresi, ...(f.listeAdresleri || [])].some((u) => u && alanAdi(u) === host));
}

// Sekmedeki sitenin tüm çerezleri (oturum çerezleri dahil) ve localStorage
async function oturumuTopla(tab) {
  const url = new URL(tab.url);
  const host = url.hostname;
  const kok = host.split('.').slice(-2).join('.');
  const parca = host.endsWith('.com.tr') || host.endsWith('.net.tr') || host.endsWith('.org.tr') ? host.split('.').slice(-3).join('.') : kok;
  const cerezler = new Map();
  for (const c of [...(await chrome.cookies.getAll({ url: tab.url })), ...(await chrome.cookies.getAll({ domain: parca }))]) {
    cerezler.set(c.domain + '|' + c.path + '|' + c.name, c);
  }
  const sameSite = { no_restriction: 'None', lax: 'Lax', strict: 'Strict', unspecified: 'Lax' };
  const cookies = [...cerezler.values()].map((c) => ({
    name: c.name, value: c.value, domain: c.hostOnly ? c.domain.replace(/^\./, '') : (c.domain.startsWith('.') ? c.domain : '.' + c.domain),
    path: c.path, expires: c.session ? -1 : Math.round(c.expirationDate || -1), httpOnly: c.httpOnly, secure: c.secure, sameSite: sameSite[c.sameSite] || 'Lax'
  }));
  let localStorageListesi = [];
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => Object.keys(localStorage).slice(0, 200).map((k) => ({ name: k, value: String(localStorage.getItem(k)).slice(0, 20000) }))
    });
    localStorageListesi = result || [];
  } catch {}
  return { cookies, origins: localStorageListesi.length ? [{ origin: url.origin, localStorage: localStorageListesi }] : [] };
}

async function basla() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || '')) {
    icerik.innerHTML = '<p class="soluk">Önce rakip firmanın sitesini açıp kendiniz giriş yapın, sonra bu düğmeye basın.</p>';
    return;
  }
  const host = alanAdi(tab.url);
  if (host === alanAdi(PANEL)) {
    icerik.innerHTML = '<p class="soluk">Bu panelin kendisi. Rakip firmanın sitesine geçip orada giriş yaptıktan sonra bu düğmeye basın.</p>';
    return;
  }
  let firmalar;
  try {
    firmalar = (await api('/firmalar'));
  } catch (e) {
    icerik.innerHTML = e.giris
      ? `<div class="mesaj bilgi">Önce panele giriş yapın, sonra bu düğmeye tekrar basın.</div><button class="ana" id="ac">Paneli aç</button>`
      : `<div class="mesaj kotu">${esc(e.message)}</div>`;
    const ac = document.getElementById('ac');
    if (ac) ac.addEventListener('click', () => chrome.tabs.create({ url: PANEL + '/giris.html' }));
    return;
  }
  const eslesen = firmaBul(firmalar, host);
  icerik.innerHTML = `
    <div class="site">Açık site: <b>${esc(host)}</b></div>
    <label>Hangi firma?
      <select id="firma">${firmalar.map((f) => `<option value="${f.id}" ${eslesen && eslesen.id === f.id ? 'selected' : ''}>${esc(f.ad)}</option>`).join('')}</select>
    </label>
    <label class="kutu"><input type="checkbox" id="liste" ${eslesen && (eslesen.listeAdresleri || []).length ? '' : 'checked'}> Açık sayfayı ürün listesi sayfası olarak ekle</label>
    <p class="soluk">Bu sitede kendiniz giriş yaptıysanız ve fiyatları görebiliyorsanız bağlayın. Şifreniz gönderilmez, sadece açık oturum paylaşılır.</p>
    <button class="ana" id="bagla">Bu siteyi panele bağla</button>
    <div id="sonuc"></div>`;
  document.getElementById('bagla').addEventListener('click', async (e) => {
    const b = e.target;
    const sonuc = document.getElementById('sonuc');
    b.disabled = true; b.textContent = 'Bağlanıyor…';
    try {
      const oturum = await oturumuTopla(tab);
      if (!oturum.cookies.length) throw new Error('Bu sitede açık oturum bulunamadı. Önce siteye giriş yapın.');
      const firmaId = document.getElementById('firma').value;
      const cevap = await api(`/firmalar/${firmaId}/oturum`, { oturum, sayfa: tab.url, listeyeEkle: document.getElementById('liste').checked });
      const t = cevap.tarama;
      const metin = t && t.ok
        ? (t.sirada ? 'Bağlandı. Robot şu an başka bir taramada; o bitince bu firmanın fiyatlarını çekecek.' : 'Bağlandı. Robot şimdi fiyatları çekiyor (birkaç dakika). Panelde bildirim olarak görünecek.')
        : t && t.anahtarYok ? 'Bağlandı. Hemen taraması için panelde Ayarlar > GitHub anahtarı girilmeli; şimdilik sıradaki taramada çekilecek.'
        : 'Bağlandı, ama robot başlatılamadı. Panelde firmanın kartından "Tara" diyebilirsiniz.';
      sonuc.innerHTML = `<div class="mesaj ${t && t.ok ? 'iyi' : 'kotu'}">${esc(metin)}</div>`;
      b.textContent = 'Tekrar bağla';
    } catch (er) {
      sonuc.innerHTML = `<div class="mesaj kotu">${esc(er.message)}</div>`;
      b.textContent = 'Bu siteyi panele bağla';
    }
    b.disabled = false;
  });
}
basla();
