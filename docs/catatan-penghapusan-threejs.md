# Catatan penghapusan Three.js dari Azaelve

Pada 21 Desember 2026, dukungan Three.js dihapus dari Azaelve atas permintaan pemilik situs.

## Yang berubah

- Izin memuat Three.js dari CDN cdnjs dicabut.
- Artikel demo Three.js dan panduan Three.js dihapus dari website.
- Semua script eksternal kini ditolak saat artikel HTML diterbitkan, termasuk Three.js dan library dari CDN lain.
- CSP sandbox artikel kembali hanya mengizinkan JavaScript inline dari artikel itu sendiri, tanpa alamat script eksternal. Fetch, XHR, WebSocket, sendBeacon, dan EventSource tetap diblokir dengan `connect-src 'none'`.
- Artikel HTML tetap berjalan di iframe sandbox tanpa akses cookie, sesi, atau DOM halaman Azaelve.

## Dampak untuk penulis

Artikel lama yang memuat Three.js dari CDN tidak akan lagi menjalankan library tersebut dan perlu ditulis ulang memakai JavaScript inline murni, misalnya Canvas 2D bawaan browser, atau diganti menjadi artikel Markdown biasa. Aturan gambar tidak berubah: gambar tetap wajib berupa link image `https://` publik langsung dengan teks alternatif.

Penghapusan ini menyederhanakan permukaan keamanan Azaelve: tidak ada lagi kode JavaScript pihak ketiga yang dimuat dari jaringan ke dalam artikel pembaca.
