# Zlapors

Platform artikel publik pseudonim yang mengutamakan privasi penulis dan mudah dicari pembaca.
Live: https://azaelve.cv

Tema simple seperti Wikipedia: putih bersih, fokus teks, sidebar, infobox, daftar isi, link biru, minim dekorasi.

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

Deploy: buat D1 `zlapors`, pasang binding DB dan variabel `ADMIN_CLAIM_HASH`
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
