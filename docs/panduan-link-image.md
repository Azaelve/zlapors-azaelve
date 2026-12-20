Di Azaelve setiap gambar harus berupa **link image**: alamat langsung `https://` ke file gambar. Kamu mengunggah gambar ke website image hosting publik, menyalin direct link-nya, lalu menempelkannya ke artikel. Cara ini membuat artikel ringan dan menghindari unggahan file berbahaya langsung ke Azaelve.

## Apa itu direct link gambar

Direct link membuka file gambarnya sendiri, biasanya berakhiran `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, atau `.avif`, misalnya:

```text
https://i.ibb.co/contoh/gambar.jpg
```

Link halaman galeri berbeda: link itu membuka halaman website berisi gambar, iklan, dan tombol lain. Link galeri **tidak** bisa dipakai sebagai gambar artikel. Bila layanan memberi beberapa pilihan, pilih yang bernama **Direct link**, **Direct URL**, **Hotlink**, atau **HTML full image**, lalu ambil alamat di dalam `src="..."` bila bentuknya kode HTML.

Tes sederhana: buka link di tab penyamaran. Bila yang tampil hanya gambar di latar kosong, itu direct link. Bila tampil halaman website lengkap, itu bukan direct link.

## Pilihan website publik

Ketentuan, batas ukuran, dan masa simpan layanan dapat berubah. Periksa halaman ketentuan layanan sebelum mengunggah gambar penting, dan simpan salinan asli gambar di perangkatmu.

- **ImgBB** di [imgbb.com](https://imgbb.com): unggah tanpa akun atau dengan akun, memberi viewer link, direct link, HTML, dan BBCode. Cocok untuk kebutuhan umum. Pilih direct link, bukan viewer link.
- **Postimages** di [postimages.org](https://postimages.org): unggah tanpa akun, memberi direct link dan hotlink untuk website/forum. Periksa pengaturan masa simpan dan metadata; akun dapat membantu mengelola gambar.
- **Catbox** di [catbox.moe](https://catbox.moe): unggah file dan menerima link file langsung yang sederhana. Baca ketentuan penggunaannya, terutama untuk penggunaan komersial dan jenis konten yang dilarang.
- **Wikimedia Commons** di [commons.wikimedia.org](https://commons.wikimedia.org): untuk gambar berlisensi bebas yang sudah ada. Buka halaman file, periksa lisensi dan atribusi, lalu salin alamat file aslinya.
- **Openverse, Unsplash, dan Pexels**: untuk mencari foto stok/berlisensi. Ikuti lisensi tiap foto, cantumkan kredit bila diminta, dan gunakan direct link yang disediakan layanan, bukan menyalin alamat pratinjau yang dapat kedaluwarsa.

Hindari Google Drive, Google Photos, Dropbox, dan media sosial sebagai host gambar artikel kecuali layanan itu memberi direct link publik yang stabil. Link berbagi mereka biasanya membuka halaman pratinjau, membutuhkan izin, atau berubah.

## Langkah membuat link image di ImgBB

- **Langkah 1:** siapkan gambar JPG, PNG, GIF, atau WebP. Kecilkan ukuran bila sangat besar; lebar sekitar 1200 sampai 1600 piksel biasanya cukup untuk artikel.
- **Langkah 2:** hapus metadata lokasi/EXIF bila gambar berasal dari kamera HP dan lokasinya sensitif. Banyak editor galeri punya pilihan hapus data lokasi saat membagikan.
- **Langkah 3:** buka [imgbb.com](https://imgbb.com), tekan **Start uploading**, pilih gambar dari perangkat.
- **Langkah 4:** atur masa kedaluwarsa menjadi tidak kedaluwarsa bila tersedia dan gambar memang untuk artikel jangka panjang.
- **Langkah 5:** unggah, lalu pada hasil unggahan cari pilihan **Direct link**. Salin alamat yang diawali `https://` dan berakhiran ekstensi gambar.
- **Langkah 6:** buka link itu di tab penyamaran untuk memastikan gambar tampil tanpa login.
- **Langkah 7:** tempel ke artikel Markdown atau HTML seperti contoh di bawah.

## Langkah di Postimages

- Buka [postimages.org](https://postimages.org), pilih gambar, dan unggah.
- Pada hasil unggahan salin **Direct link** untuk gambar penuh. Jangan memakai **Thumbnail for forums** kecuali kamu memang ingin gambar kecil yang menaut ke galeri.
- Periksa pilihan kedaluwarsa dan metadata sebelum mengunggah. Bila memakai akun, aktifkan penghapusan EXIF bila tersedia dan gambar mengandung lokasi.

## Langkah di Catbox

- Buka [catbox.moe](https://catbox.moe), pilih file gambar, lalu unggah.
- Salin link file yang diberikan. Link itu biasanya langsung menunjuk ke file gambar.
- Karena file tidak diubah layanan, hapus EXIF/GPS dan periksa isi gambar sebelum mengunggah.

## Memakai link image di Markdown

Formatnya tanda seru, teks alternatif dalam kurung siku, lalu direct link dalam kurung biasa:

```markdown
![Diagram alur pendaftaran akun samaran](https://i.ibb.co/contoh/diagram.jpg)
```

Teks alternatif wajib ada. Tulis penjelasan singkat isi gambar untuk pembaca yang tidak dapat melihatnya, misalnya `![Grafik jumlah artikel per bulan](https://...)`, bukan `![gambar](https://...)`.

Setelah gambar, beri keterangan dan kredit bila perlu:

```markdown
![Foto perpustakaan kota pada sore hari](https://contoh.com/perpustakaan.jpg)

*Foto: nama fotografer, lisensi CC BY 4.0, melalui Wikimedia Commons.*
```

## Memakai link image di HTML

Pada artikel format HTML + CSS + JavaScript, gunakan elemen `img` dengan `src` HTTPS dan `alt`:

```html
<figure>
  <img src="https://i.ibb.co/contoh/diagram.jpg" alt="Diagram alur pendaftaran akun samaran" loading="lazy" referrerpolicy="no-referrer" style="max-width:100%;height:auto">
  <figcaption>Diagram alur pendaftaran. Sumber: karya penulis.</figcaption>
</figure>
```

Jangan menambahkan `onerror`, `onclick`, atau script pelacak pada gambar. Azaelve menolak event handler dan gambar non-HTTPS saat artikel diterbitkan.

## Pemeriksaan sebelum menerbitkan

- Link diawali `https://`, bukan `http://`, `data:`, `blob:`, atau jalur file lokal.
- Link membuka gambar langsung di tab penyamaran tanpa login.
- Gambar tidak mengandung data pribadi, kode QR pribadi, dokumen identitas, atau lokasi sensitif.
- Kamu punya hak memakai gambar dan sudah menulis kredit/lisensi yang diwajibkan.
- Teks alternatif menjelaskan gambar, bukan mengulang judul artikel.
- Jumlah gambar maksimal 20 per artikel dan ukuran tampilannya tidak membuat halaman berat.
- Simpan salinan asli dan catat link-nya. Layanan gratis dapat menghapus gambar, mengubah ketentuan, atau berhenti beroperasi.

## Masalah yang sering terjadi

### Gambar tidak tampil, yang tampil hanya ikon rusak

Kemungkinan link-nya link galeri, bukan direct link, atau host melarang hotlink. Buka link di tab penyamaran, cari pilihan Direct link/Hotlink, atau pindah ke layanan lain.

### Link berakhiran .jpg tetapi tetap ditolak

Periksa apakah alamat memakai `https://`, tidak mengandung username/password, bukan alamat IP lokal, dan tidak mengandung spasi. Salin ulang link dari layanan tanpa tanda kutip tambahan.

### Gambar tampil di komputerku tetapi tidak di HP pembaca

Host mungkin memblokir wilayah, membutuhkan cookie, atau link-nya kedaluwarsa. Gunakan direct link publik yang stabil dan tes di jaringan lain.

### Bolehkah memakai gambar dari Google Images

Tidak otomatis boleh. Google Images adalah mesin pencari, bukan pemilik gambar. Buka sumber aslinya, periksa lisensi, dan gunakan gambar dari Wikimedia Commons, Openverse, Unsplash, Pexels, atau karya sendiri bila izinnya tidak jelas.

### Bolehkah mengunggah tangkapan layar percakapan

Sebaiknya tidak. Sensor nama, foto profil, nomor, tautan, dan detail pribadi sampai tidak dapat dikenali, atau tulis ulang isinya sebagai kutipan anonim. Gambar yang mengungkap identitas orang lain melanggar [aturan artikel Azaelve](https://azaelve.cv/artikel/aturan-artikel-azaelve).
