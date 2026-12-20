Azaelve mendukung **Three.js** di artikel format HTML + CSS + JavaScript, dengan keamanan diprioritaskan: hanya satu file library dari satu alamat CDN tetap yang boleh dimuat, dan artikel tetap tidak bisa mengirim data ke jaringan.

## Yang diizinkan, persisnya

- Satu tag script eksternal, hanya alamat ini, tanpa diubah sedikit pun:

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js" integrity="sha384-qOkzR5Ke/XkQxuGVJ9hpFEpDlcoLtWwVYhnJf06cLIZa2vaIptSqaubivErzmD5O" crossorigin="anonymous"></script>
```

- Versi dikunci di **0.160.0** dari cdnjs. Atribut `integrity` (SRI) membuat browser menolak file bila isinya berubah dari hash yang tercatat.
- Setelah tag itu, pakai global `THREE` dari script inline biasa. Contoh hidupnya ada di artikel [Demo Three.js di Azaelve](https://azaelve.cv/artikel/demo-threejs-azaelve).
- Maksimal **satu** script eksternal per artikel.

## Yang tetap dilarang dan diblokir

- Script eksternal lain: CDN lain, versi Three.js lain, jQuery, library apa pun. Tulis JavaScript tambahanmu inline.
- `import` module dari jaringan dan dynamic import.
- Mengirim data: `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`. CSP sandbox `connect-src 'none'` memblokirnya di browser, dan server menolak artikel yang memuat pola itu saat diterbitkan.
- Keluar dari sandbox: artikel berjalan di iframe `sandbox="allow-scripts"` tanpa `allow-same-origin`, jadi tidak bisa membaca cookie, sesi, atau DOM halaman Azaelve.
- Model/texture yang dimuat lewat jaringan bebas. Texture gambar hanya bisa dari link image `https://` publik (aturan gambar tetap berlaku) dan host gambar harus mengizinkan CORS agar WebGL bisa memakainya; bila tidak, gambar ditolak browser. Paling aman: buat geometri dan warna prosedural seperti demo, tanpa aset luar.
- Cryptominer, fingerprinting, dan kode yang membebani perangkat pembaca tetap pelanggaran [aturan artikel](https://azaelve.cv/artikel/aturan-artikel-azaelve).

## Contoh minimal siap salin

Pilih format isi **HTML + CSS + JavaScript (sandbox terisolasi)** di editor, lalu tempel:

```html
<div id="app" style="height:420px"></div>
<p id="status">Memuat Three.js…</p>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js" integrity="sha384-qOkzR5Ke/XkQxuGVJ9hpFEpDlcoLtWwVYhnJf06cLIZa2vaIptSqaubivErzmD5O" crossorigin="anonymous"></script>
<script>
(function(){
  var status=document.getElementById('status');
  if(!window.THREE){status.textContent='Three.js gagal dimuat.';return;}
  var app=document.getElementById('app');
  var renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true});}
  catch(e){status.textContent='WebGL tidak tersedia di perangkat ini.';return;}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.setSize(app.clientWidth,420);
  app.appendChild(renderer.domElement);
  var scene=new THREE.Scene();
  scene.background=new THREE.Color(0x101418);
  var camera=new THREE.PerspectiveCamera(60,app.clientWidth/420,0.1,100);
  camera.position.z=5;
  var cube=new THREE.Mesh(
    new THREE.BoxGeometry(1.6,1.6,1.6),
    new THREE.MeshStandardMaterial({color:0xb91c1c,roughness:0.35,metalness:0.1})
  );
  scene.add(cube);
  scene.add(new THREE.AmbientLight(0xffffff,0.7));
  var light=new THREE.DirectionalLight(0xffffff,2);
  light.position.set(3,4,5);
  scene.add(light);
  status.textContent='Kubus Three.js berjalan di sandbox Azaelve.';
  var reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function frame(){
    if(!document.hidden&&!reduce){cube.rotation.x+=0.01;cube.rotation.y+=0.014;}
    renderer.render(scene,camera);
    requestAnimationFrame(frame);
  }
  frame();
})();
</script>
```

## Tips agar ringan dan sopan ke pembaca

- Batasi `devicePixelRatio` maksimal 2 dan jumlah objek; HP pembaca bukan server render.
- Hormati `prefers-reduced-motion` dan berhenti menganimasikan saat tab tersembunyi, seperti contoh di atas.
- Sediakan teks penjelasan di luar canvas agar artikel tetap bermakna bila WebGL tidak tersedia, dan jangan jadikan canvas satu-satunya isi.
- Tinggi frame sandbox adalah 520px; buat canvas sekitar 420px agar teks status tetap terlihat.
- Simpan sebagai draf dulu, periksa tampilannya, baru terbitkan. Bila artikel ditolak saat terbit, pesan errornya menyebut aturan yang dilanggar.

## Kenapa dibatasi seketat ini

Library bebas dari CDN mana pun berarti kode pihak ketiga yang tidak bisa diverifikasi Azaelve berjalan di browser pembaca. Dengan satu alamat exact-URL, versi terkunci, SRI, CSP `script-src` hanya untuk file itu, dan `connect-src 'none'`, Three.js bisa dipakai untuk visual 3D tanpa membuka jalur pencurian data atau script asing. Bila versi resmi yang diizinkan berubah, panduan ini dan validasi server akan diperbarui bersamaan.
