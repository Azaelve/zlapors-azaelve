Panduan ini menjelaskan cara menulis artikel Azaelve dengan Markdown, baik langsung di editor maupun dengan mengimpor file berakhiran `.md` atau `.markdown`. Markdown adalah teks biasa dengan tanda sederhana untuk subjudul, penekanan, daftar, tautan, kutipan, dan kode.

## Ringkasan cepat

- Buat akun samaran, lalu buka **Tulis artikel**.
- Isi **Judul** pada kolom judul. Judul artikel tidak perlu ditulis lagi di dalam isi.
- Tulis isi dengan Markdown dan pastikan **Format isi** adalah **Markdown / teks**.
- Pilih kategori, hub, dan dua sampai lima tag yang relevan.
- Simpan sebagai **Draf** untuk memeriksa, atau pilih **Publik** untuk menerbitkan.
- Jika tulisan sudah ada sebagai file, gunakan **Impor dari file** di halaman Tulis artikel. File `.md` akan menjadi draf yang masih bisa disunting sebelum diterbitkan.

## Membuat file .md

File Markdown dapat dibuat dengan editor teks apa pun. Simpan file dengan akhiran `.md`, misalnya `panduan-pertamaku.md`. Gunakan pengodean teks UTF-8 bila editor menanyakan pilihan pengodean.

Nama file penting saat impor karena Azaelve memakai nama file sebagai judul awal draf. Tanda hubung dan garis bawah diubah menjadi spasi. Contohnya, `cara-membuat-artikel.md` menjadi judul awal “cara membuat artikel”. Judul itu tetap dapat diganti di editor sebelum diterbitkan.

## Judul dan heading

Judul utama artikel diisi pada kolom **Judul**, bukan dengan satu tanda pagar di isi. Di dalam isi, gunakan dua sampai empat tanda pagar untuk heading:

```markdown
Paragraf pembuka yang merangkum isi artikel.

## Bagian utama

Isi bagian utama.

### Subbagian

Isi yang lebih rinci.

#### Rincian kecil

Keterangan tambahan.
```

Dua heading atau lebih akan membentuk daftar isi otomatis. Gunakan `##` untuk bagian utama dan `###` untuk subbagian. Hindari melompat langsung dari `##` ke `####` agar struktur artikel mudah diikuti.

Satu tanda pagar seperti `# Judul` tidak dijadikan heading oleh renderer Markdown Azaelve. Bila file impor dimulai dengan `# Judul`, hapus baris itu dan masukkan judulnya ke kolom Judul, atau ubah menjadi `##` bila memang dimaksudkan sebagai subjudul.

## Paragraf dan penekanan teks

Pisahkan paragraf dengan satu baris kosong. Untuk penekanan, gunakan tanda bintang:

```markdown
Ini paragraf biasa.

Kata ini **tebal**, kata ini *miring*, dan perintah ini `npm run dev`.
```

Hasilnya adalah teks **tebal**, teks *miring*, dan kode sebaris seperti `npm run dev`.

Gunakan teks tebal untuk istilah penting, bukan untuk seluruh paragraf. Kode sebaris cocok untuk nama file, perintah, tombol, dan potongan sintaks pendek.

## Daftar

Daftar tanpa nomor dibuat dengan tanda hubung:

```markdown
- Poin pertama
- Poin kedua
- Poin ketiga
```

Hasilnya:

- Poin pertama
- Poin kedua
- Poin ketiga

Renderer Markdown Azaelve saat ini belum mengubah daftar bernomor `1.`, `2.`, `3.` menjadi daftar HTML. Untuk langkah berurutan, tulis nomornya sebagai bagian dari poin:

```markdown
- **Langkah 1:** buat akun samaran.
- **Langkah 2:** buka halaman Tulis artikel.
- **Langkah 3:** impor file Markdown.
```

## Kutipan dan garis pemisah

Kutipan diawali tanda lebih besar:

```markdown
> Menulis dengan nama samaran tetap berarti bertanggung jawab atas isi tulisan.
```

Hasilnya:

> Menulis dengan nama samaran tetap berarti bertanggung jawab atas isi tulisan.

Garis pemisah dibuat dengan tiga tanda hubung pada baris tersendiri:

```markdown
Bagian sebelum pemisah.

---

Bagian sesudah pemisah.
```

Gunakan garis pemisah seperlunya. Heading biasanya lebih jelas untuk memisahkan topik.

## Tautan atau link

Format tautan Markdown adalah teks tautan di dalam kurung siku, diikuti alamat di dalam kurung biasa:

```markdown
Baca [panduan privasi Azaelve](https://azaelve.cv/artikel/privasi-penulis-di-azaelve-yang-dilindungi-dan-batasnya).
```

Hasilnya: [panduan privasi Azaelve](https://azaelve.cv/artikel/privasi-penulis-di-azaelve-yang-dilindungi-dan-batasnya).

Di Azaelve, tautan Markdown harus memakai alamat lengkap yang diawali `http://` atau `https://`. Tautan relatif seperti `/artikel/contoh` belum diubah menjadi tautan, jadi tulis alamat lengkapnya. Hindari spasi dan tanda kurung tutup di dalam alamat karena dapat memotong tautan.

## Gambar

Sintaks gambar Markdown yang umum adalah:

```markdown
![Teks alternatif yang menjelaskan gambar](https://contoh.com/gambar.jpg)
```

Teks alternatif penting untuk pembaca yang tidak dapat melihat gambar dan membantu menjelaskan isi gambar.

Renderer Markdown Azaelve menampilkan sintaks itu sebagai gambar **hanya bila** alamatnya link image `https://` publik langsung dan teks alternatifnya terisi. Gambar `data:`, `http://`, file lokal, dan alamat privat ditolak saat artikel diterbitkan. Lihat [aturan artikel](https://azaelve.cv/artikel/aturan-artikel-azaelve) dan [panduan link image](https://azaelve.cv/artikel/cara-membuat-link-image-dengan-website-publik). Tautan berlabel juga boleh:

```markdown
[Lihat gambar contoh](https://contoh.com/gambar.jpg)
```

Gambar yang hanya tersimpan di komputer atau memakai jalur relatif seperti `gambar/foto.jpg` tidak ikut terunggah saat file `.md` diimpor. Gambar harus sudah tersedia melalui alamat HTTPS publik. Periksa juga izin penggunaan gambar dan jangan mengunggah gambar yang mengungkap identitas bila kamu menulis secara pseudonim.

Bila tampilan gambar di dalam artikel sangat penting, gunakan format **HTML + CSS + JavaScript** dan elemen gambar HTML. Konten itu berjalan dalam sandbox terisolasi. Untuk artikel teks biasa, tautan gambar Markdown lebih sederhana dan aman.

## Tabel

Sintaks tabel Markdown yang umum adalah:

```markdown
| Format | Kegunaan |
| --- | --- |
| .md | Artikel Markdown |
| .txt | Teks biasa |
| .html | Artikel HTML sandbox |
```

Renderer Markdown Azaelve **saat ini belum mengubah tabel Markdown menjadi tabel visual**. Baris tabel akan tampil sebagai teks biasa. Untuk data sederhana, ubah tabel menjadi daftar:

```markdown
- **.md:** artikel Markdown.
- **.txt:** teks biasa.
- **.html:** artikel HTML sandbox.
```

Untuk data yang memang harus sejajar, tabel dapat ditaruh di blok kode agar kolomnya tetap terbaca sebagai teks monospace:

```text
Format  Kegunaan
------  ----------------------
.md     Artikel Markdown
.txt    Teks biasa
.html   Artikel HTML sandbox
```

Bila tabel visual wajib, gunakan format HTML sandbox dengan elemen tabel HTML.

## Kode

Kode pendek di dalam kalimat memakai satu backtick:

```markdown
Simpan file sebagai `artikel.md`.
```

Kode beberapa baris memakai blok kode. Awali dan akhiri blok dengan tiga backtick pada baris tersendiri. Nama bahasa boleh ditulis sesudah tiga backtick pembuka:

```javascript
function sapa(nama) {
  return `Halo, ${nama}!`;
}

console.log(sapa("pembaca"));
```

Isi blok kode ditampilkan apa adanya dan tidak dijalankan. Ini cocok untuk contoh program, perintah terminal, konfigurasi, dan sintaks Markdown.

## Contoh file artikel lengkap

Berikut contoh isi file `belajar-markdown.md`. Judul artikel tetap diisi terpisah pada kolom Judul setelah impor:

```markdown
Markdown membantu penulis membuat artikel rapi tanpa editor rumit.

## Mengapa memakai Markdown

- File-nya ringan dan mudah dipindahkan.
- Isinya tetap terbaca sebagai teks biasa.
- Struktur artikel jelas melalui heading.

## Contoh tautan

Kunjungi [Azaelve](https://azaelve.cv) untuk membaca artikel publik.

## Contoh kode

Perintah `git status` menunjukkan keadaan repo.

## Penutup

Mulai dari artikel pendek, periksa hasilnya sebagai draf, lalu terbitkan.
```

Contoh di atas sengaja tidak memakai front matter YAML. Azaelve belum membaca metadata seperti `title`, `tags`, atau `category` dari bagian atas file `.md`. Bila file memiliki blok metadata di antara dua garis `---`, hapus blok itu sebelum impor atau sesudah menjadi draf, lalu isi judul, kategori, hub, dan tag melalui formulir editor.

## Cara mengimpor file .md

- Masuk ke akun Azaelve.
- Buka **Tulis artikel**.
- Pada kotak **Impor dari file**, pilih file `.md` atau `.markdown`.
- Tekan **Impor sebagai draf**.
- Azaelve membuka editor draf dengan isi file tersebut.
- Periksa dan ganti judul awal dari nama file bila perlu.
- Pilih kategori dan hub, lalu isi tag yang relevan.
- Pastikan format isi adalah **Markdown / teks**.
- Pilih **Draf** untuk menyimpan tanpa menerbitkan, atau **Publik** untuk menerbitkan.
- Tekan tombol simpan atau terbitkan.

Batas impor adalah **200 KB**. Isi artikel yang disimpan dibatasi **60.000 karakter**, jadi file yang sangat panjang dapat terpotong. Judul minimal empat karakter dan isi minimal 40 karakter.

Impor hanya tersedia saat membuat artikel baru. Untuk mengganti isi artikel lama dengan file baru, impor file sebagai draf baru lalu salin isinya ke editor artikel lama, atau terbitkan draf baru dan hapus artikel lama bila memang sudah tidak diperlukan.

## Menulis langsung tanpa file

File `.md` tidak wajib. Kamu dapat menulis Markdown langsung pada kotak **Isi artikel**. Cara ini cocok untuk artikel pendek dan perubahan kecil. File `.md` lebih nyaman untuk artikel panjang, cadangan lokal, atau tulisan yang dibuat dengan editor favorit.

Simpan salinan file Markdown di tempat aman bila artikel penting. Ekspor data dari dashboard juga dapat dipakai sebagai cadangan artikel yang sudah tersimpan di Azaelve.

## Pemeriksaan sebelum menerbitkan

- Judul jelas dan sesuai isi.
- Paragraf pertama merangkum topik.
- Heading mulai dari `##` dan urutannya masuk akal.
- Tautan memakai alamat lengkap `http://` atau `https://`.
- Gambar dijelaskan dengan teks alternatif atau tautan berlabel.
- Tabel sederhana diubah menjadi daftar atau blok kode.
- Blok kode ditutup dengan tiga backtick.
- Kategori, hub, dan tag sudah dipilih.
- Tidak ada nama asli, alamat, kata sandi, token, atau data pribadi yang tidak sengaja ikut tertulis.
- Mode anonim per artikel diaktifkan bila username samaran tidak ingin ditampilkan.

## Masalah yang sering terjadi

### Heading tampil sebagai teks biasa

Periksa jumlah tanda pagar dan spasi sesudahnya. Gunakan `## Bagian utama`, bukan `#Bagian utama`. Satu tanda pagar tidak dijadikan heading di isi artikel Azaelve.

### Tautan tidak bisa diklik

Pastikan formatnya `[teks](https://alamat.example)` dan alamat diawali `http://` atau `https://`. Jangan memberi spasi antara kurung siku dan kurung biasa.

### Gambar tidak muncul

Periksa apakah alamatnya direct link `https://` publik (bukan link galeri), teks alternatif terisi, dan host gambar mengizinkan hotlink. Lihat panduan link image Azaelve.

### Tabel tidak menjadi tabel

Itu juga batas renderer saat ini. Ubah menjadi daftar untuk bacaan umum, blok kode untuk data sejajar, atau tabel HTML sandbox untuk tampilan visual.

### Hasil impor berantakan

Periksa front matter YAML, heading satu tanda pagar, jalur gambar relatif, dan HTML mentah. HTML di dalam mode Markdown ditampilkan sebagai teks demi keamanan, bukan dijalankan. Gunakan format HTML sandbox hanya bila artikel memang membutuhkan HTML, CSS, atau JavaScript.

### File ditolak saat impor

Pastikan akhiran file `.md` atau `.markdown`, ukurannya tidak lebih dari 200 KB, dan isinya teks biasa. File biner atau dokumen pengolah kata harus disimpan ulang sebagai teks Markdown terlebih dahulu.

## Penutup

Mulai dengan judul yang jelas, paragraf pembuka, heading `##`, daftar, tautan, dan blok kode seperlunya. Simpan sebagai draf, baca ulang seperti pembaca, lalu terbitkan setelah kategori, hub, dan tag terisi. Dengan cara itu file `.md` sederhana dapat menjadi artikel publik yang rapi dan mudah dicari di Azaelve.
