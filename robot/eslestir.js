// Ürün adı karşılaştırma: yaş aralığı, adet ve ölçü kesin kontrol; desen/model kelimeleri benzerlik
const TR = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

// Her üründe geçen, ürünü ayırt etmeyen kelimeler (cinsiyet, yaş, ürün türü, genel kalıplar)
const GENEL = new Set(('ve ile icin li lu adet model yeni sezon toptan ozel ' +
  'bebe bebek bebegi cocuk cocugu erkek kiz unisex kids baby ' +
  'ay aylik yas yasli y yil ' +
  'takim takimi takimlari set seti tk tkm tkn zbn zibin body badi tulum tulumu elbise elbisesi ' +
  'pijama esofman alt ust hirka hirkali yelek yelekli ceket montlu mont kaban triko trikolu pelus ' +
  'mansetli fistolu firfirli baskili baskı desen desenli nakisli nakis dijital fiyonklu kapsonlu kapusonlu ' +
  'pamuk pamuklu penye welsoft lux luks bayramlik kombin parca').split(' '));

function normal(s) {
  return String(s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (h) => TR[h] || h)
    .replace(/i̇/g, 'i')
    .replace(/[’`']/g, "'")
    .replace(/(\d+)\s*'?\s*(li|lu)\b/g, '$1li')        // 3'lü -> 3li
    .replace(/(\d+)\s*[x*×]\s*(\d+)/g, '$1x$2')          // 100 x 120 -> 100x120
    .replace(/[^a-z0-9x\-\/, ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Yaş aralığını ay cinsinden çıkarır: "6/12 ay" -> [6,12], "2/5 yaş" -> [24,60], "6 Ay,9 Ay,12 Ay" -> [6,12], "2Y,3Y" -> [24,36]
function yasAraligi(ad) {
  const s = normal(ad);
  let m = s.match(/(\d{1,2})\s*[\/-]\s*(\d{1,2})\s*(ay|yas|y)\b/);
  if (m) {
    const k = m[3] === 'ay' ? 1 : 12;
    return [Number(m[1]) * k, Number(m[2]) * k];
  }
  const tekler = [...s.matchAll(/(\d{1,2})\s*(ay|yas|y)\b/g)].map((x) => Number(x[1]) * (x[2] === 'ay' ? 1 : 12));
  if (tekler.length >= 2) return [Math.min(...tekler), Math.max(...tekler)];
  if (tekler.length === 1) return [tekler[0], tekler[0]];
  return null;
}
function adet(ad) {
  const m = normal(ad).match(/(\d{1,2})li\b/);
  return m ? Number(m[1]) : null;
}
function olcu(ad) {
  const m = normal(ad).match(/\d{2,3}x\d{2,3}/);
  return m ? m[0] : null;
}

// Ürün türü: takım / elbise / tulum / body ... İki üründe de tür yazıyorsa ve hiç ortak tür yoksa farklı üründür
const TURLER = {
  takim: /\b(takim\w*|set|seti|tkm|tk|\d+li)\b/,
  elbise: /\belbise\w*\b/,
  tulum: /\b(tulum\w*|romper|salopet\w*)\b/,
  body: /\b(body|badi)\b/,
  pijama: /\bpijama\w*\b/,
  esofman: /\besofman\w*\b/,
  hirka: /\bhirka\b/,
  mont: /\b(mont|kaban|yagmurluk)\b/,
  battaniye: /\bbattaniye\w*\b/,
  zibin: /\bzibin\w*\b/,
};
function turler(ad) {
  const s = normal(ad);
  return new Set(Object.keys(TURLER).filter((k) => TURLER[k].test(s)));
}

// Kız / erkek (unisex ikisiyle de uyumlu sayılır)
function cinsiyet(ad) {
  const s = normal(ad);
  const k = /\bkiz\b/.test(s), e = /\berkek\b/.test(s);
  return k && !e ? 'kiz' : e && !k ? 'erkek' : null;
}

// İki ürünün kesin farklı olduğunu gösteren bilgi: yaş aralığı, adet, ölçü ya da ürün türü farklı
function catisma(a, b) {
  const ya = yasAraligi(a), yb = yasAraligi(b);
  if (ya && yb && (ya[0] !== yb[0] || ya[1] !== yb[1])) return 'yas';
  const aa = adet(a), ab = adet(b);
  if (aa && ab && aa !== ab) return 'adet';
  const oa = olcu(a), ob = olcu(b);
  if (oa && ob && oa !== ob) return 'olcu';
  const ca = cinsiyet(a), cb = cinsiyet(b);
  if (ca && cb && ca !== cb) return 'cinsiyet';
  const ta = turler(a), tb = turler(b);
  if (ta.size && tb.size && ![...ta].some((t) => tb.has(t))) return 'tur';
  return null;
}

function kelimeler(s, sadeceAyirt) {
  return normal(s).replace(/[\/,\-]/g, ' ').split(' ')
    .filter((p) => p.length > 1 && !/\d/.test(p))
    .filter((p) => !sadeceAyirt || !GENEL.has(p));
}

// Türkçe ekler için gevşek eşitlik: "battaniyesi" ~ "battaniye", "dinozorlar" ~ "dinozor"
const esit = (x, y) => x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)));

function dice(A, B) {
  if (!A.length || !B.length) return 0;
  const kalan = [...B];
  let ortak = 0;
  for (const p of new Set(A)) {
    const i = kalan.findIndex((q) => esit(p, q));
    if (i >= 0) { ortak++; kalan.splice(i, 1); }
  }
  return Math.round(((2 * ortak) / (new Set(A).size + new Set(B).size)) * 100) / 100;
}

// Genel benzerlik (ön eleme için) ve ayırt edici benzerlik (desen / model adı)
const benzerlik = (a, b) => dice(kelimeler(a), kelimeler(b));
const ayirtBenzerlik = (a, b) => {
  const A = kelimeler(a, true), B = kelimeler(b, true);
  if (!A.length && !B.length) return null; // ikisinde de ayırt edici kelime yok (ör. "beyaz zıbın")
  return dice(A, B);
};

module.exports = { turler, normal, benzerlik, ayirtBenzerlik, catisma, yasAraligi, adet, olcu };
