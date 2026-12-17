// Veritabanı tabloları ilk istekte kendiliğinden kurulur (migrations/0001_ilk.sql ile aynı)
const SEMA = [
  "CREATE TABLE IF NOT EXISTS firmalar ( id TEXT PRIMARY KEY, sira INTEGER DEFAULT 0, veri TEXT NOT NULL )",
  "CREATE TABLE IF NOT EXISTS urunler ( id TEXT PRIMARY KEY, firma_id TEXT NOT NULL, anahtar TEXT NOT NULL, ad TEXT NOT NULL, link TEXT, resim TEXT, fiyat REAL NOT NULL, eski_fiyat REAL, onceki_fiyat REAL, aktif INTEGER DEFAULT 1, ilk_gorulme TEXT, son_degisim TEXT )",
  "CREATE UNIQUE INDEX IF NOT EXISTS urun_firma_anahtar ON urunler(firma_id, anahtar)",
  "CREATE INDEX IF NOT EXISTS urun_firma ON urunler(firma_id)",
  "CREATE TABLE IF NOT EXISTS gecmis ( urun_id TEXT NOT NULL, fiyat REAL NOT NULL, tarih TEXT NOT NULL )",
  "CREATE INDEX IF NOT EXISTS gecmis_urun ON gecmis(urun_id)",
  "CREATE TABLE IF NOT EXISTS eslesmeler ( id TEXT PRIMARY KEY, bizim_id TEXT NOT NULL, rakip_id TEXT NOT NULL, firma_id TEXT NOT NULL, skor REAL, durum TEXT NOT NULL, kaynak TEXT, tarih TEXT )",
  "CREATE INDEX IF NOT EXISTS eslesme_bizim ON eslesmeler(bizim_id)",
  "CREATE INDEX IF NOT EXISTS eslesme_rakip ON eslesmeler(rakip_id)",
  "CREATE TABLE IF NOT EXISTS bildirimler ( id TEXT PRIMARY KEY, tarih TEXT NOT NULL, okundu INTEGER DEFAULT 0, seviye TEXT, tur TEXT, firma_id TEXT, firma_ad TEXT, bizim_urun_id TEXT, rakip_urun_id TEXT, baslik TEXT, metin TEXT )",
  "CREATE INDEX IF NOT EXISTS bildirim_tarih ON bildirimler(tarih)",
  "CREATE TABLE IF NOT EXISTS taramalar ( id TEXT PRIMARY KEY, firma_id TEXT, tarih TEXT, ok INTEGER, mesaj TEXT, urun_sayisi INTEGER )",
  "CREATE TABLE IF NOT EXISTS ayarlar ( anahtar TEXT PRIMARY KEY, deger TEXT )",
  "CREATE TABLE IF NOT EXISTS dosyalar ( ad TEXT PRIMARY KEY, tip TEXT, veri BLOB )"
];
let hazir = false;
export async function semaHazirla(env) {
  if (hazir) return;
  await env.DB.batch(SEMA.map((s) => env.DB.prepare(s)));
  hazir = true;
}
