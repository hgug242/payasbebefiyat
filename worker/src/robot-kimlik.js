// Robotun kimliği: GitHub Actions'ın verdiği OIDC jetonu doğrulanır.
// Böylece hiçbir yerde şifre/anahtar saklamaya gerek kalmaz; yalnız bizim depodaki robot erişebilir.
const JWKS_ADRESI = 'https://token.actions.githubusercontent.com/.well-known/jwks';
const YAYINCI = 'https://token.actions.githubusercontent.com';
let anahtarOnbellek = { zaman: 0, anahtarlar: null };

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

async function anahtarlar() {
  if (anahtarOnbellek.anahtarlar && Date.now() - anahtarOnbellek.zaman < 3600e3) return anahtarOnbellek.anahtarlar;
  const r = await fetch(JWKS_ADRESI);
  const { keys } = await r.json();
  anahtarOnbellek = { zaman: Date.now(), anahtarlar: keys };
  return keys;
}

export async function robotDogrula(req, env) {
  const jeton = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jeton) return { ok: false, mesaj: 'jeton yok' };
  // Yalnız bilgisayarda deneme için (wrangler dev): .dev.vars içindeki TEST_ROBOT_JETONU
  if (env.TEST_ROBOT_JETONU && jeton === env.TEST_ROBOT_JETONU) return { ok: true };
  const parcalar = jeton.split('.');
  if (parcalar.length !== 3) return { ok: false, mesaj: 'biçim' };
  const bas = JSON.parse(new TextDecoder().decode(b64url(parcalar[0])));
  const yuk = JSON.parse(new TextDecoder().decode(b64url(parcalar[1])));
  const jwk = (await anahtarlar()).find((k) => k.kid === bas.kid);
  if (!jwk) return { ok: false, mesaj: 'anahtar bulunamadı' };
  const anahtar = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const gecerli = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', anahtar, b64url(parcalar[2]), new TextEncoder().encode(parcalar[0] + '.' + parcalar[1]));
  if (!gecerli) return { ok: false, mesaj: 'imza' };
  const simdi = Date.now() / 1000;
  if (yuk.iss !== YAYINCI) return { ok: false, mesaj: 'yayıncı' };
  if (yuk.exp < simdi - 60 || yuk.nbf > simdi + 60) return { ok: false, mesaj: 'süre' };
  if (yuk.aud !== 'payasbebefiyat') return { ok: false, mesaj: 'hedef' };
  if (yuk.repository !== env.ROBOT_DEPO) return { ok: false, mesaj: 'depo' };
  return { ok: true };
}
