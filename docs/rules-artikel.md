Aturan ini dibuat agar Azaelve tetap aman untuk pembaca, penulis, dan website itu sendiri. Artikel yang melanggar dapat disembunyikan, diturunkan menjadi draf, atau dihapus. Akun yang berulang kali melanggar dapat diblokir. Moderator dapat bertindak tanpa pemberitahuan bila risikonya mendesak, misalnya phishing, malware, atau penyebaran data pribadi.

## Aturan gambar: hanya link image HTTPS

- Setiap gambar **wajib berupa link image**, yaitu alamat langsung ke file gambar yang diawali `https://`. Azaelve tidak menerima unggahan gambar langsung ke server artikel.
- Di Markdown gunakan `![teks alternatif](https://contoh.com/gambar.jpg)`. Teks alternatif wajib diisi dan menjelaskan isi gambar.
- Di HTML gunakan `<img src="https://contoh.com/gambar.jpg" alt="Penjelasan gambar">`.
- Dilarang memakai `data:` URI, `blob:`, `file:`, alamat `http://` tanpa enkripsi, alamat lokal/privat, alamat dengan username/password, dan gambar yang disamarkan sebagai file lain.
- Maksimal 20 gambar per artikel. Gunakan gambar seperlunya, kompres sebelum diunggah ke layanan gambar, dan jangan memakai gambar raksasa yang membuat halaman berat.
- Hanya unggah gambar yang kamu buat sendiri, berlisensi bebas, atau kamu punya izin memakainya. Tulis kredit dan lisensi bila diwajibkan pemilik gambar.
- Jangan mengunggah gambar berisi KTP, kartu keluarga, paspor, tiket, kode QR pribadi, kata sandi, token, alamat rumah, plat kendaraan orang lain, tangkapan layar percakapan pribadi, atau metadata lokasi. Hapus EXIF/GPS sebelum mengunggah.
- Gambar dari host luar dapat mencatat alamat IP pembaca di server host tersebut. Azaelve mengirim gambar dengan `referrerpolicy="no-referrer"` dan lazy loading, tetapi penulis tetap wajib memilih host yang tepercaya dan tidak memakai piksel pelacak.
- Dilarang gambar berkedip berbahaya, gambar menipu seperti tombol unduh palsu, captcha palsu, peringatan virus palsu, dan gambar yang meniru tampilan login.

Panduan membuat link image ada di artikel [Cara membuat link image dengan website publik](https://azaelve.cv/artikel/cara-membuat-link-image-dengan-website-publik).

## Dilarang mencuri data dan menipu pembaca

- Dilarang phishing: halaman, formulir, tombol, atau tautan yang meniru Azaelve, Google, GitHub, bank, dompet digital, sekolah, kantor, atau layanan lain untuk meminta kata sandi, OTP, PIN, kode pemulihan, private key, atau data pembayaran.
- Artikel HTML/JavaScript tidak boleh meminta kata sandi, OTP, token, cookie, atau data pribadi. Sandbox memang memblokir pengiriman jaringan, tetapi percobaan menipu tetap pelanggaran.
- Dilarang script pencuri, keylogger, clipboard hijacking, cryptominer, fingerprinting agresif, pop-up paksa, redirect paksa, dan kode yang mencoba keluar dari sandbox.
- Dilarang menyisipkan iframe, object, embed, form, base, meta refresh, event handler HTML seperti `onclick`, serta tautan `javascript:`, `vbscript:`, `data:`, `blob:`, dan `file:`.
- Tautan unduhan file executable seperti `.exe`, `.msi`, `.bat`, `.cmd`, `.scr`, `.ps1`, `.apk`, dan `.jar` dilarang di artikel publik. Bila membahas keamanan, jelaskan konsepnya tanpa menyediakan malware atau payload siap pakai.
- Dilarang tautan pemendek yang menyembunyikan tujuan berbahaya, tautan afiliasi tersembunyi, dan judul clickbait yang menjanjikan hadiah palsu.

## Spam dan manipulasi

- Dilarang spam artikel, chat, tag, hub, bookmark, follow, laporan palsu, dan pembuatan banyak akun untuk menghindari moderasi.
- Satu artikel untuk satu topik. Jangan menyalin artikel yang sama berulang-ulang dengan judul berbeda.
- Maksimal 100 tautan per artikel. Tautan harus relevan dengan isi, bukan daftar promosi.
- Dilarang SEO spam, kata kunci berulang tanpa makna, teks tersembunyi, dan artikel hasil salin tempel massal.
- Promosi produk/jasa harus jujur, relevan, dan tidak menyamar sebagai ulasan independen. Cantumkan hubungan afiliasi atau sponsor.

## Privasi dan keselamatan orang

- Dilarang doxxing: nama asli yang tidak publik, alamat, nomor telepon, email pribadi, lokasi real-time, jadwal, data keluarga, data kesehatan, dan dokumen identitas orang lain.
- Dilarang pelecehan, ancaman, pemerasan, ajakan kekerasan, dan konten yang membahayakan anak. Konten seksual yang melibatkan anak dilarang mutlak dan akan ditindak paling serius.
- Jangan menulis data pribadimu sendiri bila tidak perlu. Nama samaran tidak melindungi bila isi artikel mengungkap identitasmu.
- Cerita pengalaman pribadi harus menghilangkan detail yang dapat mengidentifikasi orang lain, kecuali ada izin jelas.

## Hak cipta dan kejujuran isi

- Tulis dengan kata-katamu sendiri. Kutipan singkat boleh dengan atribusi dan tautan sumber.
- Dilarang menyalin artikel, buku, lirik, kode, gambar, atau manga/anime bajakan secara utuh tanpa izin.
- Cantumkan sumber untuk klaim penting, statistik, dan kutipan. Bedakan fakta, opini, rumor, dan fiksi.
- Dilarang informasi palsu yang berbahaya, misalnya instruksi medis, keuangan, atau keamanan yang menyesatkan. Beri konteks dan batas keahlianmu.
- Artikel yang dibuat atau dibantu AI tetap tanggung jawab penulis; periksa fakta, tautan, dan hak ciptanya sebelum terbit.

## Keamanan teknis yang diterapkan Azaelve

- Markdown di-escape sebelum dirender, sehingga HTML mentah di mode Markdown tidak dijalankan.
- Gambar Markdown hanya dirender bila berupa link `https://` yang valid dan memiliki teks alternatif.
- Artikel HTML/CSS/JavaScript berjalan di iframe sandbox tanpa akses cookie, sesi, DOM induk, formulir, dan jaringan keluar. CSP sandbox hanya mengizinkan gambar/font/media HTTPS.
- Saat artikel diterbitkan, sistem menolak pola berbahaya yang terdeteksi, termasuk data URI, skema tautan berbahaya, form/iframe/embed, event handler, input kata sandi, gambar non-HTTPS, dan tautan executable.
- Batas laju diterapkan untuk pendaftaran, login, pemulihan, posting, dan chat. CSRF, cookie HttpOnly/Secure/SameSite, hash kata sandi PBKDF2, dan header keamanan dipakai untuk melindungi akun.
- Sistem otomatis bukan jaminan sempurna. Pembaca tetap harus waspada: periksa alamat situs sebelum login, jangan masukkan OTP/kata sandi dari tautan artikel, dan laporkan artikel mencurigakan.

## Penegakan dan banding

- Pelanggaran ringan: artikel disembunyikan atau diminta diperbaiki.
- Phishing, malware, doxxing, spam massal, dan eksploitasi: artikel dihapus dan akun dapat diblokir permanen.
- Bila artikelmu disembunyikan dan kamu merasa itu kekeliruan, perbaiki isi yang bermasalah lalu hubungi moderator melalui chat publik dengan menyebut judul artikel, tanpa membagikan data pribadi atau kode rahasia.
- Aturan dapat diperbarui mengikuti risiko baru. Versi yang berlaku adalah versi terbaru di artikel ini.
