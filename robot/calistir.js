// payasbebefiyat robotu — GitHub Actions'ta günde 3 kez çalışır.
// 1) Panelden firma ayarlarını alır  2) firmalara girip fiyatları çeker  3) panele gönderir
// 4) yeni ürünleri fotoğraf + isimle eşleştirir  5) gerekirse uygulama ikonlarını yeniler
const fs = require('fs');
const path = require('path');
const { otomatikGiris, firmaTara } = require('./tarayici');
const { eslestir } = require('./otomatik-eslestir');
const { ikonlariHazirla } = require('./ikon');

const PANEL = (process.env.PANEL_ADRESI || '').replace(/\/$/, '');
const SADECE = (process.env.FIRMA || '').trim(); // elle çalıştırmada tek firma (adı)
if (!PANEL) { console.error('PANEL_ADRESI tanımlı değil'); process.exit(1); }

let jeton = null, jetonZamani = 0;
async function kimlik() {
  if (process.env.TEST_JETON) return process.env.TEST_JETON;
  if (jeton && Date.now() - jetonZamani < 4 * 60e3) return jeton;
  // GitHub'ın bu çalışmaya özel verdiği kimlik (şifre saklamaya gerek yok)
  const r = await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=payasbebefiyat', {
    headers: { Authorization: 'Bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN }
  });
  jeton = (await r.json()).value;
  jetonZamani = Date.now();
  return jeton;
}
async function api(yol, govde) {
  for (let deneme = 1; ; deneme++) {
    try {
      const r = await fetch(PANEL + yol, {
        method: govde ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + (await kimlik()), 'Content-Type': 'application/json' },
        body: govde ? JSON.stringify(govde) : undefined
      });
      const v = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`${yol}: ${r.status} ${v.mesaj || ''}`);
      return v;
    } catch (e) {
      if (deneme >= 3) throw e;
      await new Promise((r) => setTimeout(r, 3000 * deneme));
    }
  }
}

// Panelde "Taranıyor %42" görünsün diye ilerlemeyi bildirir (en fazla 8 saniyede bir)
let sonIlerleme = 0;
function ilerleme(yuzde, metin, zorla) {
  if (!zorla && Date.now() - sonIlerleme < 8000) return;
  sonIlerleme = Date.now();
  api('/robot/ilerleme', { yuzde, metin }).catch(() => {});
}

const sure = (bas) => Math.round((Date.now() - bas) / 1000) + ' sn';

async function main() {
  const basla = Date.now();
  const { firmalar, ayarlar } = await api('/robot/baslat');
  console.log(`Panel: ${PANEL} — ${firmalar.length} firma`);

  // Bizim site önce taranır
  const sirali = [...firmalar].sort((a, b) => (b.bizim ? 1 : 0) - (a.bizim ? 1 : 0));
  const ozet = [];
  // Hangi firmaların taranacağı önceden belirlenir (ilerleme yüzdesi doğru çıksın)
  const taranacak = [];
  for (const f of sirali) {
    if (SADECE === '__eslestir') continue; // eklenti taradı, robot yalnız eşleştirir
    if (SADECE && f.ad !== SADECE && !f.bizim) continue;
    if (!f.bizim && f.tarayan === 'eklenti') continue; // bu firmayı Chrome eklentisi tarıyor
    if (!f.aktif || !(f.listeAdresleri || []).length) continue;
    // Bizim site yalnız bir kez (ilk taramada) ya da özellikle istenince ("Payas Bebe" kartından Tara) taranır
    if (f.bizim && f.sonTarama && SADECE !== f.ad) {
      console.log(`\n▶ ${f.ad}: daha önce tarandı, atlandı (yeniden taramak için kartından "Tara" deyin)`);
      continue;
    }
    const girisVar = !!(f.kullanici && f.sifre);
    f.girisGerekli = f.girisGerekli || girisVar; // bayi fiyatı için giriş gerekiyorsa (bizim site dahil)
    if (f.girisGerekli && !f.oturum && !girisVar) continue; // giriş bilgisi girilmemiş
    taranacak.push(f);
  }
  for (const [fi, f] of taranacak.entries()) {
    const firmaPay = (pay) => Math.round(((fi + Math.min(1, pay)) / taranacak.length) * 90);
    const t = Date.now();
    console.log(`\n▶ ${f.ad}`);
    let girisYapildi = false;
    if (f.girisGerekli && (f.durum === 'sirada' || !f.oturum) && f.kullanici && f.sifre) {
      const g = await otomatikGiris(f);
      console.log('  Giriş: ' + g.mesaj);
      if (!g.ok) {
        await api('/robot/firma', { firmaId: f.id, ok: false, oturumDustu: true, mesaj: g.mesaj, urunler: [] });
        ozet.push(`${f.ad}: giriş olmadı`);
        continue;
      }
      girisYapildi = true;
    }
    ilerleme(firmaPay(0), `${f.ad} taranıyor`, true);
    const sayfaIlerle = (n, son) => ilerleme(firmaPay(son ? n / son : n / (n + 8)), `${f.ad}: ${n}${son ? '/' + son : ''}. sayfa`);
    let s = await firmaTara(f, { ilerle: sayfaIlerle });
    if (s.oturumDustu && f.kullanici && f.sifre && !girisYapildi) {
      const g = await otomatikGiris(f);
      console.log('  Oturum düşmüştü, yeniden giriş: ' + g.mesaj);
      if (g.ok) { girisYapildi = true; s = await firmaTara(f, { ilerle: sayfaIlerle }); }
    }
    console.log(`  ${s.mesaj} (${sure(t)})`);
    const cevap = await api('/robot/firma', {
      firmaId: f.id, ok: s.ok, oturumDustu: !!s.oturumDustu, mesaj: s.mesaj,
      urunler: s.urunler, oturum: f.girisGerekli ? f.oturum : null, girisYapildi
    });
    if (s.ok) console.log(`  Yeni ürün: ${cevap.yeni}, fiyatı değişen: ${cevap.degisen}`);
    ozet.push(`${f.ad}: ${s.ok ? s.urunler.length + ' ürün' : s.mesaj}`);
  }

  // Eşleştirme
  console.log('\n▶ Eşleştirme');
  ilerleme(92, 'Fotoğraflar karşılaştırılıyor', true);
  const t = Date.now();
  const durum = await api('/robot/eslestirme');
  const { yeni, sifirla, surum } = await eslestir({ ...durum, firmalar });
  if (sifirla) console.log('  Eşleştirme kuralları güncellendi: eski otomatik eşleşmeler yeniden kuruluyor.');
  await api('/robot/eslesmeler', { yeni: yeni.map(({ bizimId, rakipId, firmaId, skor }) => ({ bizimId, rakipId, firmaId, skor })), ozet, sifirla, surum });
  console.log(`  ${yeni.length} yeni eşleşme (${sure(t)})`);
  for (const e of yeni.slice(0, 40)) {
    console.log(`  • [${e.firma}] ${e.bizimAd}  ⇄  ${e.rakipAd}   (isim ${e.ad.toFixed(2)}${e.foto != null ? ', foto ' + e.foto.toFixed(3) : ''})`);
  }

  // Uygulama ikonları (logo adresi değiştiyse ya da ilk çalışmada)
  const markaDosyasi = path.join(__dirname, '.onbellek', 'marka.json');
  let marka = {};
  try { marka = JSON.parse(fs.readFileSync(markaDosyasi, 'utf8')); } catch {}
  if (marka.logoAdresi !== ayarlar.logoAdresi) {
    console.log('\n▶ Uygulama ikonları hazırlanıyor');
    await ikonlariHazirla(ayarlar.logoAdresi, (ad, tip, veri) => api('/robot/dosya', { ad, tip, veri: Buffer.from(veri).toString('base64') }));
    fs.writeFileSync(markaDosyasi, JSON.stringify({ logoAdresi: ayarlar.logoAdresi }));
  }

  console.log(`\nBitti (${sure(basla)}).`);
}

main().catch((e) => { console.error('Robot hatası:', e); process.exit(1); });
