# zlapors/azaelve

**zlapors/azaelve** artinya **zlapors atau azaelve** — dua nama untuk platform yang sama.

Platform artikel publik pseudonim yang mengutamakan privasi penulis dan mudah dicari pembaca.
Live: https://azaelve.cv

Tema simple seperti Wikipedia: putih bersih, fokus teks, sidebar, infobox, daftar isi, link biru, minim dekorasi.

## Catatan perubahan nama (21 Desember 2026)
- Nama awal platform dan repo: **zlapors**.
- Nama website yang tampil ke publik kemudian diganti menjadi **Azaelve** di https://azaelve.cv.
- Nama repo GitHub diganti menjadi **zlapors-azaelve**.
- Penulisan **zlapors/azaelve** artinya **zlapors atau azaelve** — dua nama untuk platform yang sama, bukan dua platform berbeda.
- Nama internal Worker/D1 lama tetap dipertahankan agar data tidak hilang; nama internal itu tidak tampil ke pengunjung.

## Fitur
- Artikel publik, kategori, tag, hub topik, pencarian kata kunci
- Akun username samaran tanpa email; kode pemulihan ditampilkan sekali
- Artikel anonim per tulisan (username tidak ditampilkan)
- Dashboard penulis: draf/publik, sunting, hapus, bio, ekspor JSON, hapus akun
- Profil penulis pseudonim, bookmark, follow penulis
- Laporan artikel + moderasi admin (sembunyikan artikel)
- Sitemap, robots, API pencarian JSON `/api/cari?q=`
- Tanpa iklan, tanpa analitik pihak ketiga, aplikasi tidak menyimpan IP

## Privasi (jujur)
Pseudonim bukan anonimitas mutlak. Hosting/jaringan memproses metadata koneksi.
Artikel anonim tetap terhubung ke akun di basis data untuk penyuntingan dan moderasi,
hanya tidak ditampilkan ke publik.

## Teknologi
Cloudflare Worker (`src/worker.js`) + D1 (binding `DB`). Skema dibuat otomatis
saat request pertama; lihat juga `migrations/0001_init.sql`.

Deploy: buat D1 (instalasi live saat ini memakai D1/Worker internal bernama lama `zlapors` agar data tidak hilang), pasang binding DB dan variabel `ADMIN_CLAIM_HASH`
(SHA-256 base64url dari kode klaim admin), lalu arahkan custom domain ke Worker.

## Chat, profil, dan artikel interaktif
- Chat publik pseudonim `/chat` (baca tanpa akun, kirim wajib login, rate limit, moderasi admin).
- Profil: nama tampil samaran, bio, lokasi umum opsional, situs https, statistik, pengikut.
- Artikel format Markdown atau HTML+CSS+JavaScript. Mode HTML berjalan di iframe
  `sandbox="allow-scripts"` tanpa `allow-same-origin` + CSP `connect-src 'none'`:
  tidak bisa membaca cookie/sesi/DOM induk dan tidak bisa mengirim data ke jaringan.
- Impor file .md/.markdown/.txt/.html/.htm/.css/.js (maks 200 KB) menjadi draf.
- Keamanan: PBKDF2, sesi hash + cookie HttpOnly/Secure/SameSite, CSRF semua POST login,
  rate limit daftar/masuk/posting/chat, header CSP/nosniff/frame-deny/referrer-policy,
  markdown selalu di-escape sebelum render.

## Login Google / GitHub, lupa kata sandi, admin
- Tombol **Lanjut dengan Google / GitHub** di halaman masuk & daftar. Pengguna baru
  tetap memilih username samaran sendiri; yang disimpan hanya hash ID akun penyedia,
  tanpa email dan tanpa nama asli. Akun lama bisa menghubungkan Google/GitHub dari dashboard.
- **Lupa kata sandi** di `/lupa-password`: username + kode pemulihan + kata sandi baru.
  Berhasil = kode pemulihan berganti dan semua sesi lama dikeluarkan. Kode pemulihan
  baru juga bisa dibuat dari dashboard.
- **Kode klaim admin**: isi kolom "Kode klaim admin" saat membuat akun untuk menjadi
  admin/moderator. Kode hanya bisa dipakai **sekali**; yang tersimpan di server hanya
  hash-nya (`ADMIN_CLAIM_HASH`), kode aslinya tidak ada di repo ini.

### Mengaktifkan OAuth (pemilik situs)
Kode OAuth sudah siap; tombol aktif otomatis begitu empat variabel ini dipasang
sebagai secret Worker (jangan commit nilainya ke repo):

- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`

Google: buat OAuth client (Web application) di Google Cloud Console, tambahkan
Authorized redirect URI `https://azaelve.cv/auth/google/callback`
(dan `https://www.azaelve.cv/auth/google/callback` bila dipakai).
GitHub: Settings → Developer settings → OAuth Apps → New OAuth App,
Homepage URL `https://azaelve.cv`, Authorization callback URL
`https://azaelve.cv/auth/github/callback`.
Selama variabel belum dipasang, tombol tampil "(belum aktif)" dan login username
samaran tetap berjalan normal.

## Aturan artikel & link image (21 Desember 2026)
- Artikel live: [Aturan artikel Azaelve](https://azaelve.cv/artikel/aturan-artikel-azaelve)
  dan [Cara membuat link image dengan website publik](https://azaelve.cv/artikel/cara-membuat-link-image-dengan-website-publik).
  Sumber: `docs/rules-artikel.md`, `docs/panduan-link-image.md`.
- Setiap gambar wajib berupa **link image https:// publik langsung** dengan teks
  alternatif/alt; maksimal 20 gambar dan 100 tautan per artikel.
- Saat menerbitkan, server menolak data:/blob:/file:/javascript:, gambar
  non-HTTPS, form/iframe/object/embed/base/meta-refresh, event handler HTML,
  input kata sandi, dan tautan unduhan executable. Draf masih bisa disimpan
  untuk diperbaiki.
- CSP halaman utama `img-src 'self' https:`; CSP sandbox artikel HTML
  `img-src https:` tanpa data:/blob:, plus object/frame/worker/manifest none.
- Gambar Markdown `![alt](https://...)` kini dirender sebagai gambar lazy-load
  dengan `referrerpolicy="no-referrer"`.

## Three.js di artikel (21 Desember 2026)
- Artikel HTML mendukung **Three.js 0.160.0** dari satu CDN resmi exact-URL
  cdnjs dengan SRI; itu satu-satunya script eksternal yang diizinkan.
- Keamanan tetap ketat: iframe sandbox tanpa `allow-same-origin`, CSP
  `script-src` hanya inline + file Three.js tersebut, `connect-src 'none'`
  (fetch/XHR/WebSocket/sendBeacon ditolak server dan diblokir browser),
  import module jaringan dan CDN/library lain ditolak saat menerbitkan.
- Artikel live: [Panduan Three.js](https://azaelve.cv/artikel/panduan-threejs-di-azaelve)
  dan [Demo Three.js](https://azaelve.cv/artikel/demo-threejs-azaelve).
  Sumber: `docs/panduan-threejs.md`, `docs/demo-threejs.html`.
