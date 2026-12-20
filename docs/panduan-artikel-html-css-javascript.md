## HTML, CSS, dan JavaScript — bukan Java

Di Azaelve kamu bisa menulis artikel interaktif dengan **HTML** (struktur), **CSS** (tampilan), dan **JavaScript** (perilaku). Perlu diluruskan: yang didukung adalah **JavaScript**, bukan bahasa **Java**. Keduanya bahasa yang berbeda; Java tidak berjalan di browser pembaca, sedangkan JavaScript memang bahasa bawaan browser.

Artikel mode HTML cocok untuk demo interaktif, kalkulator kecil, kuis, visualisasi, atau halaman bergaya bebas. Untuk artikel teks biasa, format Markdown lebih sederhana dan lebih mudah dicari pembaca.

## Cara membuat dari dashboard

- Masuk ke akunmu, buka **Dashboard**, lalu **Tulis artikel baru**.
- Isi judul, kategori, tag, dan hub seperti artikel biasa.
- Pada pilihan **Format isi**, pilih **HTML + CSS + JavaScript (sandbox terisolasi)**.
- Tulis kode HTML-mu di kolom isi. Kamu tidak perlu menulis tag `html`, `head`, atau `body` — Azaelve membungkus kodemu secara otomatis. Cukup tulis isi halamannya saja.
- Simpan sebagai **draf** dulu untuk memeriksa hasil, baru ubah status menjadi terbit.

## Contoh lengkap: tombol penghitung

Contoh berikut menggabungkan ketiganya. HTML membuat tombolnya, CSS mempercantiknya, JavaScript membuatnya bereaksi saat diklik:

```
<style>
  .kotak { font-family: sans-serif; text-align: center; padding: 24px; }
  .kotak button {
    background: #3366cc; color: #fff; border: 0; border-radius: 6px;
    padding: 10px 18px; font-size: 16px; cursor: pointer;
  }
  .kotak button:hover { background: #2a4b8d; }
  #angka { font-size: 40px; font-weight: bold; }
</style>

<div class="kotak">
  <p id="angka">0</p>
  <button id="tambah">Tambah satu</button>
  <p>Klik tombolnya, angkanya naik.</p>
</div>

<script>
  let n = 0;
  document.getElementById("tambah").addEventListener("click", function () {
    n = n + 1;
    document.getElementById("angka").textContent = n;
  });
</script>
```

Salin contoh itu ke kolom isi dengan format HTML, simpan sebagai draf, lalu buka artikelnya — tombolnya langsung bisa diklik pembaca.

## Mengimpor dari file

Kalau kamu menulis kode di editor sendiri, gunakan fitur **Impor dari file** di dashboard. File yang diterima: `.html`, `.htm`, `.css`, dan `.js`, maksimal **200 KB**, dan hasil impor menjadi **draf** yang bisa kamu sunting sebelum diterbitkan.

- File `.html` menjadi artikel format HTML apa adanya.
- File `.css` dibungkus tag `style` dengan teks pratinjau, tinggal kamu tambahi HTML-nya.
- File `.js` dibungkus tag `script` dengan elemen `div` ber-id `app` sebagai tempat menampilkan hasil.
- Judul draf diambil dari nama file, jadi beri nama file yang jelas, misalnya `kalkulator-suhu.html`.

## Aturan sandbox dan keamanan

Kode artikelmu berjalan di dalam **iframe sandbox terisolasi**. Ini melindungi pembaca sekaligus akunmu:

- Kode tidak bisa membaca cookie, sesi login, atau isi halaman Azaelve di luar frame.
- Kode tidak bisa mengirim data ke jaringan: `fetch`, `XMLHttpRequest`, dan pengiriman formulir diblokir. Artikelmu tidak bisa memanggil API luar.
- Gambar, font, dan media hanya boleh dari link `https://` publik. Gambar wajib berupa link image langsung dengan atribut `alt`; `data:`/`blob:`/`http:` ditolak saat diterbitkan. Lihat aturan artikel dan panduan link image Azaelve.
- Library dari CDN tidak bisa dimuat karena jaringan script diblokir — tulis JavaScript murni (vanilla) dan sematkan semua CSS di dalam artikel.
- Tinggi frame tetap 520 piksel dan bisa digulir, jadi buat tampilan yang ringkas dan responsif untuk layar HP.

Karena terisolasi, jangan menulis artikel yang meminta pembaca memasukkan kata sandi atau data pribadi — formulirnya memang tidak akan terkirim ke mana pun, dan artikel seperti itu akan dimoderasi.

## Tips agar artikel HTML mudah ditemukan

- Judul, kategori, tag, dan hub tetap menentukan pencarian, sama seperti artikel Markdown.
- Isi artikel HTML tidak punya daftar isi otomatis, jadi tulis ringkasan teks di awal kodemu agar pembaca langsung paham isinya.
- Gunakan teks yang jelas di dalam HTML, bukan hanya gambar, supaya tetap terbaca di semua perangkat.

## Kapan memilih format apa

- **Markdown**: artikel teks, panduan, cerita — ringan, rapi, daftar isi otomatis.
- **HTML + CSS + JavaScript**: demo yang bisa diklik, dihitung, atau dimainkan pembaca.

Keduanya bisa anonim per artikel, dan keduanya muncul di pencarian, hub, dan profil penulis yang sama.


## Three.js

Three.js didukung lewat satu CDN resmi cdnjs 0.160.0 dengan SRI; script eksternal lain tetap ditolak dan fetch tetap diblokir. Lihat artikel Panduan Three.js di Azaelve dan `docs/panduan-threejs.md`.
