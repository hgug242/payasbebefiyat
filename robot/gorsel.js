// Ürün fotoğraflarını yapay zekâ ile karşılaştırma (DINOv2 modeli, ücretsiz, robotun içinde çalışır).
// DINOv2 aynı ürünü (renk farklı olsa bile) tanımada CLIP'ten çok daha iyi: desen ve kesim farkını görüyor.
// Her fotoğraf 512 sayılık bir "parmak izine" çevrilir; iki parmak izi ne kadar benzerse ürünler o kadar benzer.
// Parmak izleri .onbellek klasöründe saklanır, aynı fotoğraf bir daha hesaplanmaz.
const fs = require('fs');
const path = require('path');

const ONBELLEK = path.join(__dirname, '.onbellek');
const MODEL = 'Xenova/dinov2-small';
const DOSYA = path.join(ONBELLEK, 'gorseller-dino.json');
fs.mkdirSync(ONBELLEK, { recursive: true });

let bellek = {};
try { bellek = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch {}

let model = null, isleyici = null, RawImage = null;
async function modelYukle() {
  if (model) return;
  const t = await import('@huggingface/transformers');
  t.env.cacheDir = path.join(ONBELLEK, 'modeller');
  RawImage = t.RawImage;
  isleyici = await t.AutoProcessor.from_pretrained(MODEL);
  model = await t.AutoModel.from_pretrained(MODEL, { dtype: 'q8' });
}

// 512 sayıyı küçük yer kaplasın diye -127..127 aralığına sıkıştırıp saklar
function paketle(v) {
  const b = Buffer.alloc(v.length);
  for (let i = 0; i < v.length; i++) b.writeInt8(Math.max(-127, Math.min(127, Math.round(v[i] * 127))), i);
  return b.toString('base64');
}
function ac(s) {
  const b = Buffer.from(s, 'base64');
  const v = new Float32Array(b.length);
  for (let i = 0; i < b.length; i++) v[i] = b.readInt8(i) / 127;
  return v;
}

async function parmakIziHesapla(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', Referer: new URL(url).origin + '/' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const resim = await RawImage.fromBlob(await r.blob());
  const girdi = await isleyici(resim);
  const { last_hidden_state } = await model(girdi);
  const v = last_hidden_state.data.slice(0, last_hidden_state.dims[2]); // ilk (CLS) vektör
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Float32Array.from(v, (x) => x / n);
}

// Verilen fotoğraf adreslerinin parmak izlerini döndürür (Map: url -> Float32Array)
async function parmakIzleri(urller, { esZamanli = 6 } = {}) {
  const sonuc = new Map();
  const eksik = [];
  for (const u of new Set(urller.filter(Boolean))) {
    if (bellek[u]) sonuc.set(u, ac(bellek[u]));
    else eksik.push(u);
  }
  if (eksik.length) {
    console.log(`  ${eksik.length} yeni fotoğraf inceleniyor (${sonuc.size} tanesi önceden biliniyordu)…`);
    try {
      await modelYukle();
    } catch (e) {
      console.log('  Fotoğraf modeli yüklenemedi, bu sefer yalnız isimle eşleştirilecek: ' + e.message);
      return sonuc;
    }
    let i = 0, hata = 0;
    const isci = async () => {
      while (i < eksik.length) {
        const u = eksik[i++];
        try {
          const v = await parmakIziHesapla(u);
          bellek[u] = paketle(v);
          sonuc.set(u, ac(bellek[u]));
        } catch { hata++; }
        if (i % 200 === 0) console.log(`    ${i}/${eksik.length}`);
      }
    };
    await Promise.all(Array.from({ length: esZamanli }, isci));
    if (hata) console.log(`  ${hata} fotoğraf açılamadı; o ürünlerde yalnız isim kullanılacak.`);
    fs.writeFileSync(DOSYA, JSON.stringify(bellek));
  }
  return sonuc;
}

function benzerlik(a, b) {
  if (!a || !b) return null;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

module.exports = { parmakIzleri, benzerlik };
