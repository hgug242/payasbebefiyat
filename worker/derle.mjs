// Panel dosyalarını (public/) koda gömer ve tek dosyalık Worker üretir: dist/payasbebefiyat.js
import fs from 'fs';
import path from 'path';
import { build } from 'esbuild';
const TIP = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const gomulu = {};
for (const ad of fs.readdirSync('public')) gomulu['/' + ad] = { tip: TIP[path.extname(ad)] || 'application/octet-stream', icerik: fs.readFileSync(path.join('public', ad), 'utf8') };
fs.writeFileSync('src/gomulu.js', '// Otomatik üretildi (derle.mjs) — elle düzenlemeyin\nexport default ' + JSON.stringify(gomulu) + ';\n');
await build({ entryPoints: ['src/index.js'], bundle: true, format: 'esm', minify: true, outfile: 'dist/payasbebefiyat.js', target: 'es2022' });
console.log('dist/payasbebefiyat.js', fs.statSync('dist/payasbebefiyat.js').size, 'bayt');
