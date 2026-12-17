// Ürün adı benzerliği (eşleştirmenin isim tarafı)
const TR = { ç: 'c', ğ: 'g', ı: 'i', i̇: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
const DOLGU = new Set(['ve', 'ile', 'bebek', 'bebe', 'cocuk', 'icin', 'li', 'lu', 'lı', 'lü', 'adet', 'model', 'yeni', 'sezon', 'toptan', 'ozel']);

function normal(s) {
  return String(s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (h) => TR[h] || h)
    .replace(/(\d+)\s*['’]?\s*(li|lu)\b/g, '$1li')       // 3'lü -> 3li
    .replace(/(\d+)\s*[x*×]\s*(\d+)/g, '$1x$2')       // 100 x 120 -> 100x120
    .replace(/(\d+)\s*-\s*(\d+)\s*(ay|yas)/g, '$1-$2$3') // 0-3 ay -> 0-3ay
    .replace(/[^a-z0-9x\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parcalar(s) {
  return normal(s).split(' ').filter((p) => (p.length > 1 || /\d/.test(p)) && !DOLGU.has(p));
}

function benzerlik(a, b) {
  const A = new Set(parcalar(a));
  const B = new Set(parcalar(b));
  if (!A.size || !B.size) return 0;
  // Türkçe ekler için gevşek karşılaştırma: "battaniyesi" ~ "battaniye", "tulumu" ~ "tulum"
  const esit = (x, y) => x === y || (!/\d/.test(x) && Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)));
  let ortak = 0;
  for (const p of A) if (B.has(p) || [...B].some((q) => esit(p, q))) ortak++;
  let skor = (2 * ortak) / (A.size + B.size);
  // Ölçü / yaş / adet bilgisi (sayı içeren parçalar) farklıysa ciddi ceza
  const sayiA = [...A].filter((p) => /\d/.test(p));
  const sayiB = [...B].filter((p) => /\d/.test(p));
  if (sayiA.length && sayiB.length) {
    const uyusan = sayiA.filter((p) => B.has(p)).length;
    if (!uyusan) skor *= 0.45;
  }
  return Math.round(skor * 100) / 100;
}

// Ölçü / yaş / adet (sayı içeren parçalar) iki üründe de var ama hiç uyuşmuyorsa farklı üründür
function sayiCatismasi(a, b) {
  const A = parcalar(a).filter((p) => /\d/.test(p));
  const B = new Set(parcalar(b).filter((p) => /\d/.test(p)));
  return A.length > 0 && B.size > 0 && !A.some((p) => B.has(p));
}

module.exports = { normal, parcalar, benzerlik, sayiCatismasi };
