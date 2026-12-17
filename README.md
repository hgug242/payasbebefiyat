# payasbebefiyat

Payas Bebe'nin rakip fiyat takip paneli. Tamamen bulutta ve ücretsiz çalışır, dükkandaki bilgisayarın açık olması gerekmez.

| Parça | Nerede | Ne yapar |
|---|---|---|
| `worker/` | Cloudflare Workers + D1 | Panel (bilgisayar ve telefon uygulaması), veriler, bildirimler |
| `robot/` | GitHub Actions | Günde 3 kez (09:00, 13:00, 17:00) firmalara girip fiyatları çeker, ürünleri fotoğraf ve isimle eşleştirir |

## Nasıl çalışır

1. Robot panelden firma ayarlarını ve giriş bilgilerini alır.
2. Önce payasbebe.com'u, sonra her rakip firmanın sitesini tarar. Gerekirse üyelik girişi yapar, oturum düşmüşse tekrar girer.
3. Ürünleri panele gönderir. Panel yalnız değişen fiyatları kaydeder; bizimle eşleşmiş bir üründe indirim olunca bildirim oluşturur.
4. Yeni ürünleri **sormadan** eşleştirir: ürün fotoğrafı (CLIP yapay zekâ modeli) ile isim, ölçü, yaş ve adet birlikte değerlendirilir. Emin olmadığı ürünü eşleştirmez. Yanlış bir eşleşme panelde "Yanlış" ile düzeltilir ve bir daha kurulmaz.

Robot panele GitHub'ın her çalışmaya verdiği kimlikle (OIDC) bağlanır, hiçbir yerde anahtar ya da şifre saklanmaz. Firma şifreleri ve oturumları veritabanında şifreli durur.

## Elle tarama

GitHub → Actions → **Fiyat robotu** → **Run workflow**. "firma" kutusuna bir firma adı yazılırsa yalnız o firma taranır.

## Panel geliştirme

```
cd worker && npm install
echo TEST_ROBOT_JETONU=yerel-test > .dev.vars
npx wrangler dev
# başka terminalde:
cd robot && npm install && npx playwright install chromium
PANEL_ADRESI=http://localhost:8787 TEST_JETON=yerel-test node calistir.js
```
