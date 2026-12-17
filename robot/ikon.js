// Payas Bebe logosundan uygulama ikonlarını çizer ve panele yükler
const { chromium } = require('playwright');
const KIRMIZI = '#BD1840';
const BOYUTLAR = [
  ['ikon-512.png', 512, false],
  ['ikon-192.png', 192, false],
  ['ikon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
  ['favicon-32.png', 32, false]
];

function ikonHtml(boyut, kare, logoVeri) {
  const pay = kare ? 0.2 : 0.1;
  const icerik = logoVeri
    ? `<img src="${logoVeri}" style="width:${Math.round(boyut * (1 - 2 * pay - 0.04))}px">`
    : `<div style="font:800 ${Math.round(boyut * 0.2)}px Arial,sans-serif;color:${KIRMIZI}">PAYAS</div>
       <div style="font:600 ${Math.round(boyut * 0.075)}px Arial,sans-serif;color:#211F1E;letter-spacing:.45em;margin-left:.45em">BEBE</div>`;
  if (boyut <= 48) {
    return `<html><body style="margin:0"><div style="width:${boyut}px;height:${boyut}px;background:${KIRMIZI};border-radius:7px;display:flex;align-items:center;justify-content:center;font:800 22px Arial,sans-serif;color:#fff">P</div></body></html>`;
  }
  return `<html><body style="margin:0">
    <div style="width:${boyut}px;height:${boyut}px;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(boyut * 0.05)}px;${kare ? '' : `border-radius:${Math.round(boyut * 0.22)}px;`}">
      ${icerik}
      <div style="background:${KIRMIZI};color:#fff;font:700 ${Math.round(boyut * 0.07)}px Arial,sans-serif;letter-spacing:.12em;padding:${Math.round(boyut * 0.018)}px ${Math.round(boyut * 0.05)}px;border-radius:999px">FİYAT</div>
    </div></body></html>`;
}

async function ikonlariHazirla(logoAdresi, yukle) {
  let logo = null;
  try {
    const r = await fetch(logoAdresi, { headers: { 'User-Agent': 'Mozilla/5.0 payasbebefiyat' } });
    if (r.ok && (r.headers.get('content-type') || '').startsWith('image/')) {
      logo = Buffer.from(await r.arrayBuffer());
      await yukle('logo.png', r.headers.get('content-type'), logo);
    }
  } catch (e) {
    console.log('  Logo indirilemedi: ' + e.message);
  }
  const veri = logo ? 'data:image/png;base64,' + logo.toString('base64') : null;
  const tarayici = await chromium.launch();
  try {
    for (const [ad, boyut, kare] of BOYUTLAR) {
      const page = await tarayici.newPage({ viewport: { width: boyut, height: boyut } });
      await page.setContent(ikonHtml(boyut, kare, veri));
      await page.waitForTimeout(150);
      const png = await page.screenshot({ omitBackground: !kare });
      await yukle(ad, 'image/png', png);
      await page.close();
    }
  } finally {
    await tarayici.close();
  }
}

module.exports = { ikonlariHazirla };
