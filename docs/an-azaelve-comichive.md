# an.azaelve.cv — ComicHive, platform baca manga dan nonton anime

[an.azaelve.cv](https://an.azaelve.cv/) adalah subdomain Azaelve untuk **ComicHive**, platform baca manga dan nonton anime. Halaman utamanya menyapa pengunjung dengan "Welcome to Finime! Read Manga & Watch Anime" dan mengklaim lebih dari 10.000 judul, dengan rilis baru setiap hari.

## Apa yang bisa dilakukan di sana

- **Baca manga dan manhwa** lewat tombol Start Reading.
- **Nonton anime** lewat Explore Anime.
- **Daftar akun** dengan email, lalu menerima email selamat datang dari ComicHive.
- **Reset password** lewat tautan yang dikirim ke email terdaftar.

## Catatan teknis

Situs ini berjalan di server Zennith dengan nginx sebagai pintu depan. Alamat `an.azaelve.cv` mengarah langsung ke server tersebut dan sudah memakai HTTPS dengan sertifikat Let's Encrypt yang diperpanjang otomatis, jadi koneksi pengunjung terenkripsi dan alamat HTTP lama otomatis dialihkan ke HTTPS.

Email situs — selamat datang saat daftar dan tautan reset password — dikirim dari alamat resmi `admin@azaelve.cv` melalui Resend. Pada 21 Desember 2026 pengiriman email ini diperbaiki: sebelumnya pendaftaran tidak mengirim email apa pun dan konfigurasi pengiriman masih kosong, ditambah port SMTP keluar dari server diblokir. Sekarang pengiriman berjalan lewat API HTTPS Resend dan sudah terverifikasi terkirim, termasuk email reset password ke admin dan email selamat datang ke akun uji.

## Tautan

- Situs: [https://an.azaelve.cv/](https://an.azaelve.cv/)
- Platform artikel ini: [https://azaelve.cv/](https://azaelve.cv/)
