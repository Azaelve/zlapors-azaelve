// Azaelve — platform artikel publik pseudonim, privasi-first.
// Cloudflare Worker + D1. Tanpa email wajib, tanpa analytics, tanpa menyimpan IP pembaca/penulis.
const CATEGORIES = ["Teknologi","Anime & Manga","Game","Cerita","Panduan","Opini","Sains","Sejarah","Musik","Film"];
// Artikel HTML hanya boleh memakai JavaScript inline. Semua script eksternal
// ditolak dan connect-src tetap 'none' (fetch/XHR/WebSocket ditolak).
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slugify = s => String(s||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90) || "artikel";
const now = () => Math.floor(Date.now()/1000);
const fmtDate = ts => new Date(ts*1000).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"});
const excerpt = (s,n=220) => { s=String(s||"").replace(/[#>*_`\[\]()!-]/g," ").replace(/\s+/g," ").trim(); return s.length>n ? s.slice(0,n).trim()+"…" : s; };
function b64u(buf){let s="";const b=new Uint8Array(buf);for(let i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
async function sha256(s){return b64u(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));}
async function hashPass(pass,salt){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:100000,hash:"SHA-256"},key,256);
  return b64u(bits);
}
const randToken=(n=32)=>b64u(crypto.getRandomValues(new Uint8Array(n)));
function timingEq(a,b){a=String(a);b=String(b);if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0;}
function safeImageUrl(raw){
  try{
    const u=new URL(String(raw||"").trim());
    if(u.protocol!=="https:"||u.username||u.password)return null;
    const host=u.hostname.toLowerCase();
    if(!host||host==="localhost"||host.endsWith(".local")||host.endsWith(".internal"))return null;
    if(/^\d{1,3}(\.\d{1,3}){3}$/.test(host)||host.includes(":"))return null;
    if(String(raw).length>1000)return null;
    return u.href;
  }catch{return null;}
}
function validateArticle(body,format){
  const text=String(body||"");
  // Contoh sintaks di blok kode Markdown bukan konten aktif; abaikan saat memindai pola.
  const scan=format==="markdown"
    ? text.replace(/```[\s\S]*?(?:```|$)/g," ").replace(/`[^`\n]*`/g," ")
    : text;
  const reject=msg=>msg;
  if(/(?:src|href|action|formaction|poster|background)\s*=\s*["']?\s*(?:javascript|vbscript|data|blob|file):/i.test(scan))
    return reject("Tautan atau sumber data:/javascript:/blob:/file: dilarang. Gambar wajib berupa link image https://.");
  if(/url\(\s*["']?\s*(?:data|blob|file|javascript):/i.test(scan))
    return reject("CSS url() hanya boleh memakai link https://, bukan data:/blob:/file:.");
  if(/!\[[^\]]*\]\(\s*(?!https:\/\/)[^\s)]+/i.test(scan))
    return reject("Gambar Markdown wajib berupa link image https:// langsung, misalnya ![teks alternatif](https://contoh.com/gambar.jpg).");
  const mdImages=[...scan.matchAll(/!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/gi)];
  if(mdImages.length>20)return reject("Maksimal 20 gambar per artikel.");
  for(const m of mdImages){
    if(!m[1].trim())return reject("Setiap gambar wajib memiliki teks alternatif yang menjelaskan isi gambar.");
    if(!safeImageUrl(m[2]))return reject("Link image tidak valid. Gunakan alamat https:// publik langsung ke file gambar, tanpa username/password dan bukan alamat lokal/IP.");
  }
  const links=[...scan.matchAll(/https?:\/\/[^\s<>"')]+/gi)];
  if(links.length>100)return reject("Maksimal 100 tautan per artikel untuk mencegah spam.");
  if(/(?:href\s*=\s*["'][^"']*|\]\()\s*https?:\/\/[^\s<>"')]*\.(?:exe|msi|bat|cmd|scr|ps1|vbs|apk|jar)(?:[?#][^\s<>"')]*)?(?:["')\s]|$)/i.test(scan))
    return reject("Tautan unduhan file executable dilarang di artikel publik.");
  if(format==="html"){
    if(/<\s*(?:iframe|object|embed|form|base|frame|frameset|applet)\b/i.test(scan))
      return reject("Elemen iframe/object/embed/form/base dilarang di artikel HTML.");
    if(/<\s*meta\b[^>]*http-equiv\s*=\s*["']?\s*refresh/i.test(scan))
      return reject("Meta refresh/redirect otomatis dilarang di artikel HTML.");
    if(/\son[a-z]+\s*=/i.test(scan))
      return reject("Event handler HTML seperti onclick/onerror dilarang. Gunakan addEventListener di dalam script sandbox.");
    if(/<\s*input\b[^>]*type\s*=\s*["']?\s*password/i.test(scan))
      return reject("Input kata sandi dilarang di artikel. Artikel tidak boleh meminta kata sandi, OTP, atau data pribadi.");
    const imgs=[...scan.matchAll(/<\s*img\b[^>]*>/gi)];
    if(imgs.length>20)return reject("Maksimal 20 gambar per artikel.");
    for(const tag of imgs){
      const src=tag[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const alt=tag[0].match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if(!src||!safeImageUrl(src[1]||src[2]||src[3]))
        return reject("Gambar HTML wajib memakai src link image https:// publik langsung, bukan data:/http:/file lokal.");
      if(!alt||!(alt[1]||alt[2]||"").trim())
        return reject("Setiap gambar HTML wajib memiliki atribut alt yang menjelaskan isi gambar.");
      const srcset=tag[0].match(/\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if(srcset){
        for(const part of (srcset[1]||srcset[2]||"").split(",")){
          const candidate=part.trim().split(/\s+/)[0];
          if(candidate&&!safeImageUrl(candidate))return reject("Semua alamat srcset gambar wajib berupa link https:// publik.");
        }
      }
    }
    if(/<\s*(?:audio|video|source|track)\b[^>]*\bsrc\s*=\s*["']?\s*(?!https:\/\/)/i.test(scan))
      return reject("Media audio/video hanya boleh memakai link https:// publik.");
    if(/<\s*link\b[^>]*\bhref\s*=\s*["']?\s*(?!https:\/\/)/i.test(scan))
      return reject("Sumber eksternal HTML hanya boleh memakai link https:// publik.");
    // Semua script eksternal dilarang, termasuk Three.js/CDN/library lain.
    // Tulis JavaScript sendiri inline di sandbox.
    const scriptTags=[...scan.matchAll(/<\s*script\b[^>]*>/gi)];
    for(const tag of scriptTags){
      if(/\bsrc\s*=/i.test(tag[0]))
        return reject("Script eksternal dilarang, termasuk Three.js dan library dari CDN. Tulis JavaScript inline di dalam artikel.");
    }
    if(/\bimport\s*\(|\bfrom\s*["']https?:\/\//i.test(scan))
      return reject("Import module dari jaringan dilarang. Tulis JavaScript inline di dalam artikel.");
    if(/\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|navigator\.sendBeacon|new\s+EventSource/i.test(scan))
      return reject("Artikel tidak boleh mengirim data ke jaringan: fetch/XHR/WebSocket/sendBeacon dilarang dan diblokir CSP connect-src 'none'.");
  }
  return "";
}
function md(src){
  const lines=String(src||"").split(/\r?\n/);let out="",inList=false,inCode=false,code="";
  const inline=s=>{
    const codes=[];
    let t=esc(s).replace(/`([^`]+)`/g,(m,c)=>{codes.push(c);return "\u0000"+(codes.length-1)+"\u0000";});
    t=t
    .replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>")
    .replace(/!\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,(m,alt,src)=>{
      const safe=safeImageUrl(src.replace(/&amp;/g,"&"));
      return safe?`<img src="${esc(safe)}" alt="${alt}" loading="lazy" decoding="async" referrerpolicy="no-referrer" style="max-width:100%;height:auto">`:m;
    })
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" rel="nofollow noopener noreferrer" target="_blank">$1</a>');
    return t.replace(/\u0000(\d+)\u0000/g,(m,i)=>"<code>"+codes[+i]+"</code>");
  };
  for(const line of lines){
    if(line.trim().startsWith("```")){ if(inCode){out+=`<pre><code>${esc(code)}</code></pre>`;code="";inCode=false;}else inCode=true; continue; }
    if(inCode){code+=line+"\n";continue;}
    const h=line.match(/^(#{2,4})\s+(.+)/);
    if(h){ if(inList){out+="</ul>";inList=false;} const lvl=h[1].length; out+=`<h${lvl} id="${slugify(h[2])}">${inline(h[2])}<span class="editlink">[<a href="#isi">sunting</a>]</span></h${lvl}>`; continue; }
    if(/^\s*[-*]\s+/.test(line)){ if(!inList){out+="<ul>";inList=true;} out+=`<li>${inline(line.replace(/^\s*[-*]\s+/,""))}</li>`; continue; }
    if(inList){out+="</ul>";inList=false;}
    if(/^\s*>\s?/.test(line)){out+=`<blockquote>${inline(line.replace(/^\s*>\s?/,""))}</blockquote>`;continue;}
    if(/^\s*---+\s*$/.test(line)){out+="<hr>";continue;}
    if(line.trim()) out+=`<p>${inline(line)}</p>`;
  }
  if(inList)out+="</ul>"; if(inCode)out+=`<pre><code>${esc(code)}</code></pre>`;
  return out;
}
function toc(src){
  const hs=[...String(src||"").matchAll(/^(#{2,4})\s+(.+)$/gm)];
  if(hs.length<2)return "";
  return `<div class="toc"><div class="toc-title">Daftar isi</div><ol>${hs.map((h,i)=>`<li class="toc-l${h[1].length}"><a href="#${slugify(h[2])}">${i+1} ${esc(h[2])}</a></li>`).join("")}</ol></div>`;
}

function sandboxFrame(code,title){
  // Artikel HTML/CSS/JS dijalankan di iframe sandbox TANPA allow-same-origin:
  // origin-nya opaque, tidak bisa membaca cookie/sesi/DOM halaman induk.
  // CSP di dalam frame melarang jaringan keluar kecuali gambar/font/media https.
  // data:/blob: sengaja tidak diizinkan: gambar wajib link image https publik.
  const doc=`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https:; font-src https:; media-src https:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; manifest-src 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:sans-serif;margin:16px;color:#202122}img{max-width:100%;height:auto}</style></head><body>${code}</body></html>`;
  return `<iframe title="${esc(title)}" sandbox="allow-scripts" referrerpolicy="no-referrer" loading="lazy" style="width:100%;height:520px;border:1px solid #a2a9b1;background:#fff" srcdoc="${esc(doc)}"></iframe>
  <p class="meta">Konten interaktif di atas berjalan dalam sandbox terisolasi: tidak dapat mengakses akun, cookie, atau sesi pembaca, dan tidak dapat mengirim data ke jaringan.</p>`;
}
let ready=null;
const SCHEMA_VERSION="20261221-2";
async function ensureDB(env){
  if(ready)return ready;
  const p=(async()=>{
    // Jalur cepat: skema sudah versi ini, jangan jalankan puluhan statement
    // seeding/upsert di setiap isolate dingin (penyebab Error 1101 sesaat).
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)").run();
    const v=await env.DB.prepare("SELECT value FROM settings WHERE key='schema_version'").first();
    if(v&&v.value===SCHEMA_VERSION)return;
    const stmts=[
`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,pass_hash TEXT NOT NULL,salt TEXT NOT NULL,recovery_hash TEXT,bio TEXT DEFAULT '',role TEXT DEFAULT 'author',banned INTEGER DEFAULT 0,created_at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL,csrf TEXT NOT NULL,expires_at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS articles(id INTEGER PRIMARY KEY,slug TEXT UNIQUE NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,category TEXT NOT NULL,tags TEXT DEFAULT '',hub_slug TEXT DEFAULT '',author_id INTEGER NOT NULL,anonymous INTEGER DEFAULT 0,status TEXT DEFAULT 'published',views INTEGER DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS hubs(slug TEXT PRIMARY KEY,name TEXT NOT NULL,description TEXT DEFAULT '',owner_id INTEGER,created_at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS bookmarks(user_id INTEGER NOT NULL,article_id INTEGER NOT NULL,PRIMARY KEY(user_id,article_id))`,
`CREATE TABLE IF NOT EXISTS follows(user_id INTEGER NOT NULL,author_id INTEGER NOT NULL,PRIMARY KEY(user_id,author_id))`,
`CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY,article_id INTEGER NOT NULL,reporter_id INTEGER,reason TEXT NOT NULL,status TEXT DEFAULT 'open',created_at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS attempts(bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,window_start INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status,created_at DESC)`,
`CREATE INDEX IF NOT EXISTS idx_articles_cat ON articles(category,status)`,
`CREATE INDEX IF NOT EXISTS idx_articles_author ON articles(author_id,status)`,
`CREATE INDEX IF NOT EXISTS idx_articles_hub ON articles(hub_slug,status)`,
`CREATE TABLE IF NOT EXISTS chat_messages(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,body TEXT NOT NULL,created_at INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS idx_chat_created ON chat_messages(created_at DESC)`,
`CREATE TABLE IF NOT EXISTS oauth_accounts(provider TEXT NOT NULL,provider_id_hash TEXT NOT NULL,user_id INTEGER NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(provider,provider_id_hash))`,
`CREATE TABLE IF NOT EXISTS oauth_pending(token_hash TEXT PRIMARY KEY,provider TEXT NOT NULL,provider_id_hash TEXT NOT NULL,suggested TEXT DEFAULT '',link_user_id INTEGER,expires_at INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)`,
`CREATE TABLE IF NOT EXISTS email_codes(user_id INTEGER NOT NULL,purpose TEXT NOT NULL,code_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER DEFAULT 0,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,purpose))`];
    for(const s of stmts) await env.DB.prepare(s).run();
    // Username 'azaelve' milik pemilik situs: akun sistem memakai 'azaelve_sistem'
    // agar Muhammad bisa mendaftar sebagai Azaelve dengan kode klaim admin.
    await env.DB.prepare("UPDATE users SET username='azaelve_sistem',bio=REPLACE(bio,'Zlapors','Azaelve') WHERE id=1 AND role='system' AND username IN ('azaelve','zlapors') AND NOT EXISTS(SELECT 1 FROM users WHERE username='azaelve_sistem' AND id<>1)").run();
    await env.DB.prepare("UPDATE articles SET title=REPLACE(title,'Zlapors','Azaelve'),body=REPLACE(body,'Zlapors','Azaelve'),tags=REPLACE(tags,'zlapors','azaelve'),slug=REPLACE(slug,'zlapors','azaelve') WHERE author_id=1").run();
    const cols=(await env.DB.prepare("PRAGMA table_info(users)").all()).results.map(c=>c.name);
    for(const [col,def] of [["display_name","TEXT DEFAULT ''"],["website","TEXT DEFAULT ''"],["location","TEXT DEFAULT ''"],["email_hash","TEXT"],["email_enc","TEXT"],["email_verified_at","INTEGER"],["pending_email_hash","TEXT"],["pending_email_enc","TEXT"]])
      if(!cols.includes(col)) await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${col} ${def}`).run();
    await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_hash ON users(email_hash) WHERE email_hash IS NOT NULL").run();
    const acols=(await env.DB.prepare("PRAGMA table_info(articles)").all()).results.map(c=>c.name);
    if(!acols.includes("format")) await env.DB.prepare("ALTER TABLE articles ADD COLUMN format TEXT DEFAULT 'markdown'").run();
    const c=await env.DB.prepare("SELECT COUNT(*) n FROM hubs").first();
    if(!c.n){
      const hubs=[["teknologi","Teknologi","Komputer, internet, perangkat lunak, dan privasi digital."],
      ["anime-manga","Anime & Manga","Ulasan, panduan menonton, dan diskusi karya."],
      ["game","Game","Panduan, ulasan, dan cerita dunia game."],
      ["cerita","Cerita","Fiksi, pengalaman, dan tulisan personal pseudonim."],
      ["panduan","Panduan","Tutorial langkah demi langkah yang mudah dicari."],
      ["opini","Opini","Gagasan dan sudut pandang penulis."]];
      for(const h of hubs) await env.DB.prepare("INSERT OR IGNORE INTO hubs(slug,name,description,created_at) VALUES(?,?,?,?)").bind(h[0],h[1],h[2],now()).run();
    }

    // Akun sistem digabung ke akun pemilik Azaelve (admin) atas permintaan
    // pemilik 21 Des 2026: semua artikel/referensi sistem dipindah, lalu akun
    // sistem dihapus dan tidak dibuat lagi selama akun pemilik ada. Pada
    // instalasi baru tanpa pemilik, akun sistem tetap dibuat untuk seeding.
    const owner=await env.DB.prepare("SELECT id FROM users WHERE lower(username)='azaelve' AND role='admin'").first();
    let authorId=1;
    if(owner){
      authorId=owner.id;
      const sys=await env.DB.prepare("SELECT id FROM users WHERE username='azaelve_sistem' AND role='system'").first();
      if(sys&&sys.id!==owner.id){
        const sid=sys.id,oid=owner.id;
        const moves=[
          ["UPDATE articles SET author_id=? WHERE author_id=?",[oid,sid]],
          ["UPDATE hubs SET owner_id=? WHERE owner_id=?",[oid,sid]],
          ["UPDATE chat_messages SET user_id=? WHERE user_id=?",[oid,sid]],
          ["UPDATE reports SET reporter_id=? WHERE reporter_id=?",[oid,sid]],
          ["INSERT OR IGNORE INTO bookmarks(user_id,article_id) SELECT ?,article_id FROM bookmarks WHERE user_id=?",[oid,sid]],
          ["DELETE FROM bookmarks WHERE user_id=?",[sid]],
          ["INSERT OR IGNORE INTO follows(user_id,author_id) SELECT ?,author_id FROM follows WHERE user_id=? AND author_id<>?",[oid,sid,oid]],
          ["INSERT OR IGNORE INTO follows(user_id,author_id) SELECT user_id,? FROM follows WHERE author_id=? AND user_id<>?",[oid,sid,oid]],
          ["DELETE FROM follows WHERE user_id=? OR author_id=?",[sid,sid]],
          ["DELETE FROM sessions WHERE user_id=?",[sid]],
          ["DELETE FROM oauth_accounts WHERE user_id=?",[sid]],
          ["DELETE FROM email_codes WHERE user_id=?",[sid]],
          ["DELETE FROM users WHERE id=? AND role='system'",[sid]],
        ];
        for(const [sql,bind] of moves) await env.DB.prepare(sql).bind(...bind).run();
      }
    }else{
      await env.DB.prepare("INSERT OR IGNORE INTO users(id,username,pass_hash,salt,bio,role,created_at) VALUES(1,'azaelve_sistem',?,?,'Akun sistem Azaelve.','system',?)")
        .bind(randToken(24),randToken(16),now()).run();
    }
    const ruleSeeds=[
      ["aturan-artikel-azaelve","Aturan artikel Azaelve","Panduan","aturan,rules,keamanan,gambar,link-image","panduan","Aturan ini dibuat agar Azaelve tetap aman untuk pembaca, penulis, dan website itu sendiri. Artikel yang melanggar dapat disembunyikan, diturunkan menjadi draf, atau dihapus. Akun yang berulang kali melanggar dapat diblokir. Moderator dapat bertindak tanpa pemberitahuan bila risikonya mendesak, misalnya phishing, malware, atau penyebaran data pribadi.\n\n## Aturan gambar: hanya link image HTTPS\n\n- Setiap gambar **wajib berupa link image**, yaitu alamat langsung ke file gambar yang diawali `https://`. Azaelve tidak menerima unggahan gambar langsung ke server artikel.\n- Di Markdown gunakan `![teks alternatif](https://contoh.com/gambar.jpg)`. Teks alternatif wajib diisi dan menjelaskan isi gambar.\n- Di HTML gunakan `<img src=\"https://contoh.com/gambar.jpg\" alt=\"Penjelasan gambar\">`.\n- Dilarang memakai `data:` URI, `blob:`, `file:`, alamat `http://` tanpa enkripsi, alamat lokal/privat, alamat dengan username/password, dan gambar yang disamarkan sebagai file lain.\n- Maksimal 20 gambar per artikel. Gunakan gambar seperlunya, kompres sebelum diunggah ke layanan gambar, dan jangan memakai gambar raksasa yang membuat halaman berat.\n- Hanya unggah gambar yang kamu buat sendiri, berlisensi bebas, atau kamu punya izin memakainya. Tulis kredit dan lisensi bila diwajibkan pemilik gambar.\n- Jangan mengunggah gambar berisi KTP, kartu keluarga, paspor, tiket, kode QR pribadi, kata sandi, token, alamat rumah, plat kendaraan orang lain, tangkapan layar percakapan pribadi, atau metadata lokasi. Hapus EXIF/GPS sebelum mengunggah.\n- Gambar dari host luar dapat mencatat alamat IP pembaca di server host tersebut. Azaelve mengirim gambar dengan `referrerpolicy=\"no-referrer\"` dan lazy loading, tetapi penulis tetap wajib memilih host yang tepercaya dan tidak memakai piksel pelacak.\n- Dilarang gambar berkedip berbahaya, gambar menipu seperti tombol unduh palsu, captcha palsu, peringatan virus palsu, dan gambar yang meniru tampilan login.\n\nPanduan membuat link image ada di artikel [Cara membuat link image dengan website publik](https://azaelve.cv/artikel/cara-membuat-link-image-dengan-website-publik).\n\n## Dilarang mencuri data dan menipu pembaca\n\n- Dilarang phishing: halaman, formulir, tombol, atau tautan yang meniru Azaelve, Google, GitHub, bank, dompet digital, sekolah, kantor, atau layanan lain untuk meminta kata sandi, OTP, PIN, kode pemulihan, private key, atau data pembayaran.\n- Artikel HTML/JavaScript tidak boleh meminta kata sandi, OTP, token, cookie, atau data pribadi. Sandbox memang memblokir pengiriman jaringan, tetapi percobaan menipu tetap pelanggaran.\n- Dilarang script pencuri, keylogger, clipboard hijacking, cryptominer, fingerprinting agresif, pop-up paksa, redirect paksa, dan kode yang mencoba keluar dari sandbox.\n- Dilarang menyisipkan iframe, object, embed, form, base, meta refresh, event handler HTML seperti `onclick`, serta tautan `javascript:`, `vbscript:`, `data:`, `blob:`, dan `file:`.\n- Tautan unduhan file executable seperti `.exe`, `.msi`, `.bat`, `.cmd`, `.scr`, `.ps1`, `.apk`, dan `.jar` dilarang di artikel publik. Bila membahas keamanan, jelaskan konsepnya tanpa menyediakan malware atau payload siap pakai.\n- Dilarang tautan pemendek yang menyembunyikan tujuan berbahaya, tautan afiliasi tersembunyi, dan judul clickbait yang menjanjikan hadiah palsu.\n\n## Spam dan manipulasi\n\n- Dilarang spam artikel, chat, tag, hub, bookmark, follow, laporan palsu, dan pembuatan banyak akun untuk menghindari moderasi.\n- Satu artikel untuk satu topik. Jangan menyalin artikel yang sama berulang-ulang dengan judul berbeda.\n- Maksimal 100 tautan per artikel. Tautan harus relevan dengan isi, bukan daftar promosi.\n- Dilarang SEO spam, kata kunci berulang tanpa makna, teks tersembunyi, dan artikel hasil salin tempel massal.\n- Promosi produk/jasa harus jujur, relevan, dan tidak menyamar sebagai ulasan independen. Cantumkan hubungan afiliasi atau sponsor.\n\n## Privasi dan keselamatan orang\n\n- Dilarang doxxing: nama asli yang tidak publik, alamat, nomor telepon, email pribadi, lokasi real-time, jadwal, data keluarga, data kesehatan, dan dokumen identitas orang lain.\n- Dilarang pelecehan, ancaman, pemerasan, ajakan kekerasan, dan konten yang membahayakan anak. Konten seksual yang melibatkan anak dilarang mutlak dan akan ditindak paling serius.\n- Jangan menulis data pribadimu sendiri bila tidak perlu. Nama samaran tidak melindungi bila isi artikel mengungkap identitasmu.\n- Cerita pengalaman pribadi harus menghilangkan detail yang dapat mengidentifikasi orang lain, kecuali ada izin jelas.\n\n## Hak cipta dan kejujuran isi\n\n- Tulis dengan kata-katamu sendiri. Kutipan singkat boleh dengan atribusi dan tautan sumber.\n- Dilarang menyalin artikel, buku, lirik, kode, gambar, atau manga/anime bajakan secara utuh tanpa izin.\n- Cantumkan sumber untuk klaim penting, statistik, dan kutipan. Bedakan fakta, opini, rumor, dan fiksi.\n- Dilarang informasi palsu yang berbahaya, misalnya instruksi medis, keuangan, atau keamanan yang menyesatkan. Beri konteks dan batas keahlianmu.\n- Artikel yang dibuat atau dibantu AI tetap tanggung jawab penulis; periksa fakta, tautan, dan hak ciptanya sebelum terbit.\n\n## Keamanan teknis yang diterapkan Azaelve\n\n- Markdown di-escape sebelum dirender, sehingga HTML mentah di mode Markdown tidak dijalankan.\n- Gambar Markdown hanya dirender bila berupa link `https://` yang valid dan memiliki teks alternatif.\n- Artikel HTML/CSS/JavaScript berjalan di iframe sandbox tanpa akses cookie, sesi, DOM induk, formulir, dan jaringan keluar. CSP sandbox hanya mengizinkan JavaScript inline serta gambar/font/media HTTPS; semua script eksternal, termasuk Three.js, ditolak dan fetch/XHR/WebSocket tetap diblokir connect-src 'none'.\n- Saat artikel diterbitkan, sistem menolak pola berbahaya yang terdeteksi, termasuk data URI, skema tautan berbahaya, form/iframe/embed, event handler, input kata sandi, gambar non-HTTPS, dan tautan executable.\n- Batas laju diterapkan untuk pendaftaran, login, pemulihan, posting, dan chat. CSRF, cookie HttpOnly/Secure/SameSite, hash kata sandi PBKDF2, dan header keamanan dipakai untuk melindungi akun.\n- Sistem otomatis bukan jaminan sempurna. Pembaca tetap harus waspada: periksa alamat situs sebelum login, jangan masukkan OTP/kata sandi dari tautan artikel, dan laporkan artikel mencurigakan.\n\n## Penegakan dan banding\n\n- Pelanggaran ringan: artikel disembunyikan atau diminta diperbaiki.\n- Phishing, malware, doxxing, spam massal, dan eksploitasi: artikel dihapus dan akun dapat diblokir permanen.\n- Bila artikelmu disembunyikan dan kamu merasa itu kekeliruan, perbaiki isi yang bermasalah lalu hubungi moderator melalui chat publik dengan menyebut judul artikel, tanpa membagikan data pribadi atau kode rahasia.\n- Aturan dapat diperbarui mengikuti risiko baru. Versi yang berlaku adalah versi terbaru di artikel ini.\n"],
      ["cara-membuat-link-image-dengan-website-publik","Cara membuat link image dengan website publik","Panduan","gambar,link-image,imgbb,postimages,catbox,panduan","panduan","Di Azaelve setiap gambar harus berupa **link image**: alamat langsung `https://` ke file gambar. Kamu mengunggah gambar ke website image hosting publik, menyalin direct link-nya, lalu menempelkannya ke artikel. Cara ini membuat artikel ringan dan menghindari unggahan file berbahaya langsung ke Azaelve.\n\n## Apa itu direct link gambar\n\nDirect link membuka file gambarnya sendiri, biasanya berakhiran `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, atau `.avif`, misalnya:\n\n```text\nhttps://i.ibb.co/contoh/gambar.jpg\n```\n\nLink halaman galeri berbeda: link itu membuka halaman website berisi gambar, iklan, dan tombol lain. Link galeri **tidak** bisa dipakai sebagai gambar artikel. Bila layanan memberi beberapa pilihan, pilih yang bernama **Direct link**, **Direct URL**, **Hotlink**, atau **HTML full image**, lalu ambil alamat di dalam `src=\"...\"` bila bentuknya kode HTML.\n\nTes sederhana: buka link di tab penyamaran. Bila yang tampil hanya gambar di latar kosong, itu direct link. Bila tampil halaman website lengkap, itu bukan direct link.\n\n## Pilihan website publik\n\nKetentuan, batas ukuran, dan masa simpan layanan dapat berubah. Periksa halaman ketentuan layanan sebelum mengunggah gambar penting, dan simpan salinan asli gambar di perangkatmu.\n\n- **ImgBB** di [imgbb.com](https://imgbb.com): unggah tanpa akun atau dengan akun, memberi viewer link, direct link, HTML, dan BBCode. Cocok untuk kebutuhan umum. Pilih direct link, bukan viewer link.\n- **Postimages** di [postimages.org](https://postimages.org): unggah tanpa akun, memberi direct link dan hotlink untuk website/forum. Periksa pengaturan masa simpan dan metadata; akun dapat membantu mengelola gambar.\n- **Catbox** di [catbox.moe](https://catbox.moe): unggah file dan menerima link file langsung yang sederhana. Baca ketentuan penggunaannya, terutama untuk penggunaan komersial dan jenis konten yang dilarang.\n- **Wikimedia Commons** di [commons.wikimedia.org](https://commons.wikimedia.org): untuk gambar berlisensi bebas yang sudah ada. Buka halaman file, periksa lisensi dan atribusi, lalu salin alamat file aslinya.\n- **Openverse, Unsplash, dan Pexels**: untuk mencari foto stok/berlisensi. Ikuti lisensi tiap foto, cantumkan kredit bila diminta, dan gunakan direct link yang disediakan layanan, bukan menyalin alamat pratinjau yang dapat kedaluwarsa.\n\nHindari Google Drive, Google Photos, Dropbox, dan media sosial sebagai host gambar artikel kecuali layanan itu memberi direct link publik yang stabil. Link berbagi mereka biasanya membuka halaman pratinjau, membutuhkan izin, atau berubah.\n\n## Langkah membuat link image di ImgBB\n\n- **Langkah 1:** siapkan gambar JPG, PNG, GIF, atau WebP. Kecilkan ukuran bila sangat besar; lebar sekitar 1200 sampai 1600 piksel biasanya cukup untuk artikel.\n- **Langkah 2:** hapus metadata lokasi/EXIF bila gambar berasal dari kamera HP dan lokasinya sensitif. Banyak editor galeri punya pilihan hapus data lokasi saat membagikan.\n- **Langkah 3:** buka [imgbb.com](https://imgbb.com), tekan **Start uploading**, pilih gambar dari perangkat.\n- **Langkah 4:** atur masa kedaluwarsa menjadi tidak kedaluwarsa bila tersedia dan gambar memang untuk artikel jangka panjang.\n- **Langkah 5:** unggah, lalu pada hasil unggahan cari pilihan **Direct link**. Salin alamat yang diawali `https://` dan berakhiran ekstensi gambar.\n- **Langkah 6:** buka link itu di tab penyamaran untuk memastikan gambar tampil tanpa login.\n- **Langkah 7:** tempel ke artikel Markdown atau HTML seperti contoh di bawah.\n\n## Langkah di Postimages\n\n- Buka [postimages.org](https://postimages.org), pilih gambar, dan unggah.\n- Pada hasil unggahan salin **Direct link** untuk gambar penuh. Jangan memakai **Thumbnail for forums** kecuali kamu memang ingin gambar kecil yang menaut ke galeri.\n- Periksa pilihan kedaluwarsa dan metadata sebelum mengunggah. Bila memakai akun, aktifkan penghapusan EXIF bila tersedia dan gambar mengandung lokasi.\n\n## Langkah di Catbox\n\n- Buka [catbox.moe](https://catbox.moe), pilih file gambar, lalu unggah.\n- Salin link file yang diberikan. Link itu biasanya langsung menunjuk ke file gambar.\n- Karena file tidak diubah layanan, hapus EXIF/GPS dan periksa isi gambar sebelum mengunggah.\n\n## Memakai link image di Markdown\n\nFormatnya tanda seru, teks alternatif dalam kurung siku, lalu direct link dalam kurung biasa:\n\n```markdown\n![Diagram alur pendaftaran akun samaran](https://i.ibb.co/contoh/diagram.jpg)\n```\n\nTeks alternatif wajib ada. Tulis penjelasan singkat isi gambar untuk pembaca yang tidak dapat melihatnya, misalnya `![Grafik jumlah artikel per bulan](https://...)`, bukan `![gambar](https://...)`.\n\nSetelah gambar, beri keterangan dan kredit bila perlu:\n\n```markdown\n![Foto perpustakaan kota pada sore hari](https://contoh.com/perpustakaan.jpg)\n\n*Foto: nama fotografer, lisensi CC BY 4.0, melalui Wikimedia Commons.*\n```\n\n## Memakai link image di HTML\n\nPada artikel format HTML + CSS + JavaScript, gunakan elemen `img` dengan `src` HTTPS dan `alt`:\n\n```html\n<figure>\n  <img src=\"https://i.ibb.co/contoh/diagram.jpg\" alt=\"Diagram alur pendaftaran akun samaran\" loading=\"lazy\" referrerpolicy=\"no-referrer\" style=\"max-width:100%;height:auto\">\n  <figcaption>Diagram alur pendaftaran. Sumber: karya penulis.</figcaption>\n</figure>\n```\n\nJangan menambahkan `onerror`, `onclick`, atau script pelacak pada gambar. Azaelve menolak event handler dan gambar non-HTTPS saat artikel diterbitkan.\n\n## Pemeriksaan sebelum menerbitkan\n\n- Link diawali `https://`, bukan `http://`, `data:`, `blob:`, atau jalur file lokal.\n- Link membuka gambar langsung di tab penyamaran tanpa login.\n- Gambar tidak mengandung data pribadi, kode QR pribadi, dokumen identitas, atau lokasi sensitif.\n- Kamu punya hak memakai gambar dan sudah menulis kredit/lisensi yang diwajibkan.\n- Teks alternatif menjelaskan gambar, bukan mengulang judul artikel.\n- Jumlah gambar maksimal 20 per artikel dan ukuran tampilannya tidak membuat halaman berat.\n- Simpan salinan asli dan catat link-nya. Layanan gratis dapat menghapus gambar, mengubah ketentuan, atau berhenti beroperasi.\n\n## Masalah yang sering terjadi\n\n### Gambar tidak tampil, yang tampil hanya ikon rusak\n\nKemungkinan link-nya link galeri, bukan direct link, atau host melarang hotlink. Buka link di tab penyamaran, cari pilihan Direct link/Hotlink, atau pindah ke layanan lain.\n\n### Link berakhiran .jpg tetapi tetap ditolak\n\nPeriksa apakah alamat memakai `https://`, tidak mengandung username/password, bukan alamat IP lokal, dan tidak mengandung spasi. Salin ulang link dari layanan tanpa tanda kutip tambahan.\n\n### Gambar tampil di komputerku tetapi tidak di HP pembaca\n\nHost mungkin memblokir wilayah, membutuhkan cookie, atau link-nya kedaluwarsa. Gunakan direct link publik yang stabil dan tes di jaringan lain.\n\n### Bolehkah memakai gambar dari Google Images\n\nTidak otomatis boleh. Google Images adalah mesin pencari, bukan pemilik gambar. Buka sumber aslinya, periksa lisensi, dan gunakan gambar dari Wikimedia Commons, Openverse, Unsplash, Pexels, atau karya sendiri bila izinnya tidak jelas.\n\n### Bolehkah mengunggah tangkapan layar percakapan\n\nSebaiknya tidak. Sensor nama, foto profil, nomor, tautan, dan detail pribadi sampai tidak dapat dikenali, atau tulis ulang isinya sebagai kutipan anonim. Gambar yang mengungkap identitas orang lain melanggar [aturan artikel Azaelve](https://azaelve.cv/artikel/aturan-artikel-azaelve).\n"]
    ];
    for(const s of ruleSeeds){
      await env.DB.prepare("INSERT INTO articles(slug,title,body,category,tags,hub_slug,author_id,status,format,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'published','markdown',?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,body=excluded.body,category=excluded.category,tags=excluded.tags,hub_slug=excluded.hub_slug,author_id=excluded.author_id,status='published',format='markdown',updated_at=excluded.updated_at")
        .bind(s[0],s[1],s[5],s[2],s[3],s[4],authorId,now(),now()).run();
    }
    // Three.js dihapus 21 Des 2026: hapus demo/panduan sistem lama dan
    // terbitkan catatan penghapusannya. Idempoten pada setiap ensureDB.
    await env.DB.prepare("DELETE FROM articles WHERE author_id=? AND slug IN ('panduan-threejs-di-azaelve','demo-threejs-azaelve')").bind(authorId).run();
    await env.DB.prepare("INSERT INTO articles(slug,title,body,category,tags,hub_slug,author_id,status,format,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'published','markdown',?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,body=excluded.body,category=excluded.category,tags=excluded.tags,hub_slug=excluded.hub_slug,author_id=excluded.author_id,status='published',format='markdown',updated_at=excluded.updated_at")
      .bind("catatan-penghapusan-threejs","Catatan penghapusan Three.js dari Azaelve","Pada 21 Desember 2026, dukungan Three.js dihapus dari Azaelve atas permintaan pemilik situs.\n\n## Yang berubah\n\n- Izin memuat Three.js dari CDN cdnjs dicabut.\n- Artikel demo Three.js dan panduan Three.js dihapus dari website.\n- Semua script eksternal kini ditolak saat artikel HTML diterbitkan, termasuk Three.js dan library dari CDN lain.\n- CSP sandbox artikel kembali hanya mengizinkan JavaScript inline dari artikel itu sendiri, tanpa alamat script eksternal. Fetch, XHR, WebSocket, sendBeacon, dan EventSource tetap diblokir dengan `connect-src 'none'`.\n- Artikel HTML tetap berjalan di iframe sandbox tanpa akses cookie, sesi, atau DOM halaman Azaelve.\n\n## Dampak untuk penulis\n\nArtikel lama yang memuat Three.js dari CDN tidak akan lagi menjalankan library tersebut dan perlu ditulis ulang memakai JavaScript inline murni, misalnya Canvas 2D bawaan browser, atau diganti menjadi artikel Markdown biasa. Aturan gambar tidak berubah: gambar tetap wajib berupa link image `https://` publik langsung dengan teks alternatif.\n\nPenghapusan ini menyederhanakan permukaan keamanan Azaelve: tidak ada lagi kode JavaScript pihak ketiga yang dimuat dari jaringan ke dalam artikel pembaca.\n","Panduan","threejs,penghapusan,keamanan,panduan","panduan",authorId,now(),now()).run();
    const a=await env.DB.prepare("SELECT COUNT(*) n FROM articles").first();
    if(!a.n){
      const seeds=[
["Selamat datang di Azaelve","Panduan","azaelve,panduan,privasi","panduan",
`## Apa itu Azaelve

Azaelve adalah tempat menulis artikel publik dengan nama samaran. Pembaca bisa mencari artikel berdasarkan kata kunci, kategori, tag, hub, atau penulis, tanpa harus membuat akun.

## Cara mulai menulis

- Buat akun dengan **username samaran**. Email tidak diminta.
- Simpan kode pemulihan yang ditampilkan sekali saat mendaftar.
- Tulis artikel dari dashboard, pilih kategori dan tag agar mudah ditemukan.
- Aktifkan mode anonim per artikel bila nama samaranmu tidak ingin ditampilkan.

## Prinsip

Tampilan dibuat sederhana seperti ensiklopedia: putih bersih, fokus pada teks, sidebar, infobox, dan daftar isi. Tidak ada iklan dan tidak ada pelacak analitik.`],
["Privasi penulis di Azaelve: yang dilindungi dan batasnya","Teknologi","privasi,pseudonim,keamanan","teknologi",
`## Yang tidak diminta

Azaelve tidak meminta nama asli, email, nomor telepon, atau foto profil. Identitas publikmu adalah username samaran yang kamu pilih.

## Yang tidak disimpan aplikasi

Aplikasi tidak menyimpan alamat IP pembaca atau penulis, tidak memasang analitik pihak ketiga, dan kata sandi disimpan sebagai hash PBKDF2, bukan teks asli.

## Batas yang jujur

Privasi pseudonim bukan anonimitas mutlak. Penyedia hosting dan jaringan tetap memproses metadata koneksi untuk mengantarkan halaman. Artikel anonim tetap terhubung ke akunmu di basis data agar kamu bisa menyuntingnya dan moderasi bisa bekerja, hanya saja hubungan itu tidak ditampilkan ke publik. Isi tulisanmu sendiri juga bisa mengungkap identitas bila kamu menulis detail pribadi.

## Saran praktis

- Gunakan username yang tidak dipakai di tempat lain.
- Jangan menulis nama, alamat, sekolah, atau tempat kerja bila tidak perlu.
- Gunakan kata sandi unik dan simpan kode pemulihan di tempat aman.`],
["Cara membuat artikel yang mudah dicari pembaca","Panduan","seo,pencarian,menulis","panduan",
`## Judul yang jelas

Tulis judul seperti pertanyaan atau topik yang dicari orang. Judul spesifik lebih mudah ditemukan daripada judul puitis yang kabur.

## Struktur

- Awali dengan ringkasan singkat.
- Gunakan subjudul ## untuk bagian utama, daftar isi dibuat otomatis.
- Pilih satu kategori dan dua sampai lima tag yang relevan.
- Masukkan artikel ke hub yang sesuai.

## Isi

Jawab pertanyaan utama di paragraf awal, lalu beri detail, contoh, dan sumber. Artikel yang rapi lebih mudah dibaca dan dibagikan.`]];
      for(const s of seeds){
        await env.DB.prepare("INSERT OR IGNORE INTO articles(slug,title,body,category,tags,hub_slug,author_id,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'published',?,?)")
          .bind(slugify(s[0]),s[0],s[4],s[1],s[2],s[3],authorId,now(),now()).run();
      }
    }
    await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('schema_version',?)").bind(SCHEMA_VERSION).run();
  })();
  ready=p;
  // Kegagalan sesaat tidak boleh meracuni isolate selamanya.
  p.catch(()=>{if(ready===p)ready=null;});
  return p;
}
async function currentUser(req,env){
  const cookie=req.headers.get("cookie")||"";
  const m=cookie.match(/(?:^|;\s*)zl_session=([^;]+)/); if(!m)return null;
  let token; try{token=decodeURIComponent(m[1]);}catch{return null;}
  const th=await sha256(token);
  const row=await env.DB.prepare("SELECT u.*,s.csrf FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(th,now()).first();
  if(!row||row.banned)return null;
  return row;
}


const emailReady=env=>!!env.RESEND_API_KEY;
const normEmail=e=>String(e||"").trim().toLowerCase();
const validEmail=e=>/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e)&&e.length<=254;
async function emailKey(env){
  const material=env.EMAIL_ENCRYPTION_KEY||env.ADMIN_CLAIM_HASH||"azaelve-email";
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("azaelve-email:"+material));
  return crypto.subtle.importKey("raw",digest,"AES-GCM",false,["encrypt","decrypt"]);
}
async function encryptEmail(env,email){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:"AES-GCM",iv},await emailKey(env),new TextEncoder().encode(email));
  return b64u(iv)+"."+b64u(ct);
}
function unb64u(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";const bin=atob(s),b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);return b;}
async function decryptEmail(env,enc){
  try{const [iv,ct]=String(enc||"").split(".");
  const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64u(iv)},await emailKey(env),unb64u(ct));
  return new TextDecoder().decode(pt);}catch{return "";}
}
function maskEmail(email){const [a,d]=String(email||"").split("@");return a&&d?esc(a.slice(0,2)+"•••@"+d):"";}
async function sendEmail(env,to,subject,text){
  if(!emailReady(env))return false;
  const r=await fetch("https://api.resend.com/emails",{method:"POST",
    headers:{authorization:`Bearer ${env.RESEND_API_KEY}`,"content-type":"application/json"},
    body:JSON.stringify({from:env.EMAIL_FROM||"Azaelve <no-reply@mail.azaelve.cv>",to:[to],subject,text})});
  return r.ok;
}
async function issueEmailCode(env,userId,email,purpose){
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%100000000).padStart(8,"0");
  await env.DB.prepare("INSERT OR REPLACE INTO email_codes(user_id,purpose,code_hash,expires_at,attempts,created_at) VALUES(?,?,?,?,0,?)")
    .bind(userId,purpose,await sha256(userId+":"+purpose+":"+code),now()+600,now()).run();
  const label=purpose==="verify"?"verifikasi email":"reset kata sandi";
  return sendEmail(env,email,`Kode ${label} Azaelve`,
    `Kode ${label} Azaelve kamu: ${code}\n\nKode berlaku 10 menit dan hanya bisa dipakai sekali. Abaikan email ini bila kamu tidak memintanya. Jangan bagikan kode ini ke siapa pun.`);
}
async function checkEmailCode(env,userId,purpose,code){
  const row=await env.DB.prepare("SELECT * FROM email_codes WHERE user_id=? AND purpose=?").bind(userId,purpose).first();
  if(!row||row.expires_at<now()||row.attempts>=5){if(row)await env.DB.prepare("DELETE FROM email_codes WHERE user_id=? AND purpose=?").bind(userId,purpose).run();return false;}
  if(!timingEq(await sha256(userId+":"+purpose+":"+String(code||"").trim()),row.code_hash)){
    await env.DB.prepare("UPDATE email_codes SET attempts=attempts+1 WHERE user_id=? AND purpose=?").bind(userId,purpose).run();return false;}
  await env.DB.prepare("DELETE FROM email_codes WHERE user_id=? AND purpose=?").bind(userId,purpose).run();return true;
}
const OAUTH={
  google:{label:"Google",mark:"G",idEnv:"GOOGLE_CLIENT_ID",secretEnv:"GOOGLE_CLIENT_SECRET",
    authUrl:"https://accounts.google.com/o/oauth2/v2/auth",tokenUrl:"https://oauth2.googleapis.com/token",
    userUrl:"https://openidconnect.googleapis.com/v1/userinfo",scope:"openid"},
  github:{label:"GitHub",mark:"GH",idEnv:"GITHUB_CLIENT_ID",secretEnv:"GITHUB_CLIENT_SECRET",
    authUrl:"https://github.com/login/oauth/authorize",tokenUrl:"https://github.com/login/oauth/access_token",
    userUrl:"https://api.github.com/user",scope:"read:user"}
};
const oauthReady=(env,provider)=>!!(env[OAUTH[provider].idEnv]&&env[OAUTH[provider].secretEnv]);
function oauthButtons(env){
  const btn=provider=>{
    const o=OAUTH[provider];
    return oauthReady(env,provider)
      ? `<a href="/auth/${provider}"><span class="mark">${o.mark}</span> Lanjut dengan ${o.label}</a>`
      : `<span class="disabled" title="Pemilik situs belum mengaktifkan login ${o.label}"><span class="mark">${o.mark}</span> ${o.label} (belum aktif)</span>`;
  };
  return `<div class="oauth">${btn("google")}${btn("github")}</div>
<p class="meta">Login Google/GitHub hanya dipakai untuk membuktikan akunmu. Azaelve tidak menyimpan email atau nama aslimu; kamu tetap memilih username samaran.</p>
<div class="orline">atau dengan username samaran</div>`;
}
async function adminClaimRole(env,claim){
  if(!claim||!env.ADMIN_CLAIM_HASH)return "author";
  if(!timingEq(await sha256(claim),env.ADMIN_CLAIM_HASH))return "author";
  const used=await env.DB.prepare("SELECT value FROM settings WHERE key='admin_claim_used'").first();
  return used?"author":"admin";
}
async function consumeAdminClaim(env,role){
  if(role==="admin")
    await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('admin_claim_used',?)").bind(String(now())).run();
}
function cookieVal(req,name){
  const m=(req.headers.get("cookie")||"").match(new RegExp("(?:^|;\\s*)"+name+"=([^;]+)"));
  return m?decodeURIComponent(m[1]):"";
}
async function oauthStart(env,provider,url,user){
  const o=OAUTH[provider];
  if(!oauthReady(env,provider))
    return html(layout({title:`Login ${o.label} belum aktif`,user,content:`<h1>Login ${o.label} belum aktif</h1>
<p>Pemilik situs belum memasang kredensial aplikasi ${o.label}, jadi tombol ini belum bisa dipakai. Masuk dengan username samaran tetap bisa.</p>
<p><a href="/masuk">Masuk</a> · <a href="/daftar">Buat akun samaran</a></p>`}),503);
  const state=randToken(24);
  const verifier=randToken(32);
  const challenge=b64u(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));
  const link=user&&url.searchParams.get("link")==="1"?"1":"0";
  const params=new URLSearchParams({client_id:env[o.idEnv],redirect_uri:`${url.origin}/auth/${provider}/callback`,
    response_type:"code",scope:o.scope,state});
  if(provider==="google"){params.set("code_challenge",challenge);params.set("code_challenge_method","S256");params.set("prompt","select_account");}
  const cookie=`zl_oauth=${encodeURIComponent(state+"."+verifier+"."+link)}; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`;
  return redirect(`${o.authUrl}?${params}`,{"set-cookie":cookie});
}
async function oauthCallback(env,provider,url,req,user){
  const o=OAUTH[provider];
  const fail=msg=>html(layout({title:"Login gagal",user,content:`<h1>Login ${o.label} gagal</h1><p>${esc(msg)}</p><p><a href="/masuk">Coba masuk lagi</a></p>`}),400,
    {"set-cookie":"zl_oauth=; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0"});
  if(!oauthReady(env,provider))return fail("Login ini belum diaktifkan pemilik situs.");
  const code=url.searchParams.get("code")||"",state=url.searchParams.get("state")||"";
  const [savedState,verifier,link]=cookieVal(req,"zl_oauth").split(".");
  if(!code||!state||!savedState||!timingEq(state,savedState))return fail("Sesi login kedaluwarsa atau tidak cocok. Ulangi dari halaman masuk.");
  const body=new URLSearchParams({client_id:env[o.idEnv],client_secret:env[o.secretEnv],code,
    redirect_uri:`${url.origin}/auth/${provider}/callback`,grant_type:"authorization_code"});
  if(provider==="google")body.set("code_verifier",verifier||"");
  const tokenRes=await fetch(o.tokenUrl,{method:"POST",headers:{accept:"application/json","content-type":"application/x-www-form-urlencoded","user-agent":"Azaelve"},body});
  const token=await tokenRes.json().catch(()=>({}));
  if(!tokenRes.ok||!token.access_token)return fail("Kode login ditolak penyedia. Ulangi dari halaman masuk.");
  const userRes=await fetch(o.userUrl,{headers:{authorization:`Bearer ${token.access_token}`,accept:"application/json","user-agent":"Azaelve"}});
  const profile=await userRes.json().catch(()=>({}));
  const providerId=provider==="google"?profile.sub:profile.id;
  if(!userRes.ok||!providerId)return fail("Profil penyedia tidak bisa dibaca. Ulangi dari halaman masuk.");
  const idHash=await sha256(`${provider}:${providerId}`);
  const clear={"set-cookie":"zl_oauth=; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0"};
  // Hubungkan ke akun yang sedang login
  if(link==="1"&&user){
    const taken=await env.DB.prepare("SELECT user_id FROM oauth_accounts WHERE provider=? AND provider_id_hash=?").bind(provider,idHash).first();
    if(taken&&taken.user_id!==user.id)return fail(`Akun ${o.label} ini sudah terhubung ke akun Azaelve lain.`);
    await env.DB.prepare("INSERT OR IGNORE INTO oauth_accounts(provider,provider_id_hash,user_id,created_at) VALUES(?,?,?,?)")
      .bind(provider,idHash,user.id,now()).run();
    return redirect("/dashboard",clear);
  }
  const linked=await env.DB.prepare("SELECT u.* FROM oauth_accounts oa JOIN users u ON u.id=oa.user_id WHERE oa.provider=? AND oa.provider_id_hash=?")
    .bind(provider,idHash).first();
  if(linked){
    if(linked.banned)return fail("Akun ini diblokir.");
    const session=await makeSession(env,linked.id);
    return new Response(null,{status:303,headers:{location:"/dashboard","set-cookie":[clear["set-cookie"],session]}});
  }
  // Akun baru: pilih username samaran dulu, jangan pakai nama/email penyedia.
  const pending=randToken(24);
  const suggested=provider==="github"?String(profile.login||"").replace(/[^A-Za-z0-9_]/g,"_").slice(0,30):"";
  await env.DB.prepare("INSERT INTO oauth_pending(token_hash,provider,provider_id_hash,suggested,expires_at) VALUES(?,?,?,?,?)")
    .bind(await sha256(pending),provider,idHash,suggested,now()+900).run();
  return new Response(null,{status:303,headers:{location:"/auth/selesai",
    "set-cookie":[clear["set-cookie"],`zl_oauth_pending=${encodeURIComponent(pending)}; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=900`]}});
}
async function oauthFinishPage(env,req,user,error=""){
  const pending=cookieVal(req,"zl_oauth_pending");
  const row=pending?await env.DB.prepare("SELECT * FROM oauth_pending WHERE token_hash=? AND expires_at>?").bind(await sha256(pending),now()).first():null;
  if(!row)return html(layout({title:"Sesi login kedaluwarsa",user,content:`<h1>Sesi login kedaluwarsa</h1><p>Ulangi login Google/GitHub dari halaman masuk.</p><p><a href="/masuk">Masuk</a></p>`}),400);
  const o=OAUTH[row.provider];
  const content=`<h1>Pilih username samaran</h1><div class="subtitle">Langkah terakhir login ${o.label}</div>
${error?`<div class="error">${esc(error)}</div>`:""}
<div class="notice">Akun ${o.label} kamu terverifikasi. Azaelve tidak menyimpan email atau nama aslimu.
Pilih username samaran untuk tampil publik — boleh berbeda dari nama akun ${o.label} kamu.</div>
<form method="post" action="/auth/selesai">
<div class="field"><label>Username samaran</label><input type="text" name="username" pattern="[A-Za-z0-9_]{3,30}" required value="${esc(row.suggested||"")}" autocomplete="username"></div>
<div class="field"><label>Kata sandi (opsional, untuk masuk tanpa ${o.label})</label><input type="password" name="password" minlength="10" autocomplete="new-password"></div>
<div class="field"><label>Kode klaim admin (khusus pemilik situs, boleh kosong)</label><input type="password" name="admin_claim" autocomplete="off"></div>
<button class="btn">Buat akun dan masuk</button></form>`;
  return html(layout({title:"Pilih username samaran",user,content}),error?400:200);
}
function forgotPage(env,user,error="",notice=""){
  const content=`<h1>Lupa kata sandi</h1><div class="subtitle">Pulihkan akun dengan kode pemulihan</div>
${error?`<div class="error">${esc(error)}</div>`:""}${notice?`<div class="notice">${esc(notice)}</div>`:""}
<h2>Reset lewat email</h2>
${emailReady(env)?`<p class="meta">Masukkan email terverifikasi yang terhubung ke akunmu. Kami mengirim kode sekali pakai yang berlaku 10 menit. Respons halaman ini selalu sama, terdaftar atau tidak, agar email pengguna tidak bocor.</p>
<form method="post" action="/lupa-password/email"><div class="field"><label>Email</label><input type="email" name="email" required autocomplete="email"></div><button class="plain">Kirim kode reset</button></form>
<form method="post" action="/lupa-password/kode">
<div class="field"><label>Email</label><input type="email" name="email" required autocomplete="email"></div>
<div class="field"><label>Kode dari email</label><input type="text" name="code" inputmode="numeric" pattern="[0-9]{8}" required autocomplete="one-time-code"></div>
<div class="field"><label>Kata sandi baru</label><input type="password" name="password" minlength="10" required autocomplete="new-password"></div>
<button class="btn">Reset kata sandi dengan kode email</button></form>`:`<p class="meta">Reset lewat email belum aktif karena pemilik situs belum memasang Resend. Gunakan kode pemulihan di bawah.</p>`}
<h2>Reset lewat kode pemulihan</h2>
<div class="notice">Masukkan username samaran dan <strong>kode pemulihan</strong> yang ditampilkan sekali saat kamu mendaftar.
Setelah berhasil, kode pemulihan lama tidak berlaku dan kamu menerima kode baru. Semua sesi login lama dikeluarkan.</div>
<form method="post" action="/lupa-password">
<div class="field"><label>Username samaran</label><input type="text" name="username" pattern="[A-Za-z0-9_]{3,30}" required autocomplete="username"></div>
<div class="field"><label>Kode pemulihan</label><input type="text" name="recovery" required autocomplete="off" spellcheck="false"></div>
<div class="field"><label>Kata sandi baru</label><input type="password" name="password" minlength="10" required autocomplete="new-password"></div>
<button class="btn">Atur kata sandi baru</button></form>
<p>Ingat kata sandimu? <a href="/masuk">Masuk</a> · Belum punya akun? <a href="/daftar">Buat akun samaran</a></p>
<p class="meta">Email bersifat opsional. Tanpa email terverifikasi dan tanpa kode pemulihan, akun pseudonim tidak bisa dipulihkan.</p>`;
  return html(layout({title:"Lupa kata sandi",user,content}),error?400:200);
}
function layout({title,user,content,sidebarExtra="",desc="Azaelve — artikel publik pseudonim yang mengutamakan privasi penulis dan mudah dicari pembaca."}){
  const auth=user?`<a href="/dashboard">${esc(user.username)}</a> · <a href="/tulis">Tulis artikel</a> · <form class="inline" method="post" action="/keluar"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="linkbtn">Keluar</button></form>`
    :`<a href="/masuk">Masuk</a> · <a href="/daftar">Buat akun</a>`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — Azaelve</title><meta name="description" content="${esc(desc)}">
<link rel="icon" href="/favicon.svg">
<style>
:root{--bg:#f6f6f6;--surface:#fff;--surface-2:#f8f9fa;--surface-3:#eaecf0;--text:#202122;--muted:#54595d;--border:#a2a9b1;--border-light:#eaecf0;--link:#3366cc;--link-visited:#795cb2;--accent:#3366cc;--accent-dark:#2a4b8d;--accent-hover:#447ff5;--notice-bg:#eaf3ff;--notice-border:#a7d7f9;--warn-bg:#fef6e7;--warn-border:#fc3;--error-bg:#fee7e6;--error-border:#d33;--shadow:0 1px 2px rgba(0,0,0,.06)}
@media(prefers-color-scheme:dark){:root{--bg:#101418;--surface:#1b1f24;--surface-2:#22262c;--surface-3:#2c3138;--text:#eaecf0;--muted:#a2a9b1;--border:#54595d;--border-light:#333a42;--link:#88a3e8;--link-visited:#c5a3ff;--notice-bg:#1d2b3a;--notice-border:#3366cc;--warn-bg:#3a2f14;--warn-border:#a80;--error-bg:#3d1a1a;--error-border:#d33;--shadow:none}}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15.5px;line-height:1.7;-webkit-font-smoothing:antialiased}
::selection{background:#b3d4fc;color:#000}
a{color:var(--link);text-decoration:none}
a:hover{text-decoration:underline}
a:visited{color:var(--link-visited)}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
/* Header */
.topbar{position:sticky;top:0;z-index:50;background:var(--surface);border-bottom:1px solid var(--notice-border);box-shadow:var(--shadow);padding:10px 20px;display:flex;gap:20px;align-items:center}
.brand{flex:none;line-height:1.15}
.logo{font-family:Georgia,'Times New Roman',serif;font-size:29px;color:var(--text);letter-spacing:.2px}
.logo:hover{text-decoration:none}
.logo:visited{color:var(--text)}
.tagline{font-size:12px;color:var(--muted)}
.searchbox{flex:1;max-width:560px;margin:0 auto;display:flex}
.searchbox input{flex:1;min-width:0;padding:8px 12px;border:1px solid var(--border);border-right:0;border-radius:3px 0 0 3px;font:inherit;font-size:15px;background:var(--surface);color:var(--text)}
.searchbox input::placeholder{color:var(--muted)}
.searchbox button{padding:8px 16px;border:1px solid var(--border);border-radius:0 3px 3px 0;background:var(--surface-2);color:var(--text);cursor:pointer;font:inherit}
.searchbox button:hover{background:var(--surface-3)}
.personal{flex:none;font-size:13.5px;white-space:nowrap}
.inline{display:inline}
.linkbtn{background:none;border:0;color:var(--link);cursor:pointer;font:inherit;padding:0}
.linkbtn:hover{text-decoration:underline}
/* Mobile nav (pengganti sidebar di layar kecil) */
.mobilenav{display:none;background:var(--surface);border-bottom:1px solid var(--border-light);padding:0 12px;overflow-x:auto;white-space:nowrap;-webkit-overflow-scrolling:touch}
.mobilenav a{display:inline-block;padding:9px 10px;font-size:14px;color:var(--link)}
.mobilenav a:visited{color:var(--link)}
/* Layout */
.wrap{display:flex;max-width:1320px;margin:0 auto;align-items:flex-start;gap:8px;padding:0 12px}
.sidebar{width:196px;flex:none;padding:20px 12px 32px 8px;font-size:13.5px;position:sticky;top:64px;max-height:calc(100vh - 64px);overflow-y:auto}
.sidebar h3{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);border-bottom:1px solid var(--border-light);padding-bottom:4px;margin:18px 0 7px;font-weight:600}
.sidebar h3:first-child{margin-top:0}
.sidebar ul,.sidebar ol{list-style:none;margin:0;padding:0}
.sidebar li{margin:1px 0}
.sidebar li a{display:block;padding:3px 8px;border-radius:3px;color:var(--link)}
.sidebar li a:visited{color:var(--link)}
.sidebar li a:hover{background:var(--surface-3);text-decoration:none}
.sidebar .rank li a{padding-left:8px}
.main{flex:1;min-width:0;background:var(--surface);border:1px solid var(--notice-border);border-top:0;padding:26px 36px 44px;min-height:82vh}
.main p{margin:10px 0}
h1{font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:32px;border-bottom:1px solid var(--border);padding-bottom:7px;margin:0 0 6px;line-height:1.25;overflow-wrap:break-word}
h2{font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:23px;border-bottom:1px solid var(--border);padding-bottom:4px;margin:32px 0 12px;line-height:1.3}
h3{font-size:17.5px;margin:24px 0 8px;line-height:1.35}
h4{font-size:15.5px;margin:18px 0 6px}
.subtitle{font-size:13px;color:var(--muted);margin-bottom:16px}
.editlink{font-family:sans-serif;font-size:12px;margin-left:10px;white-space:nowrap}
.lead{font-size:16.5px}
/* Infobox & TOC */
.infobox{float:right;width:290px;border:1px solid var(--border);background:var(--surface-2);margin:4px 0 18px 24px;font-size:13.5px;line-height:1.55;border-collapse:collapse}
.infobox th{background:var(--surface-3);text-align:center;padding:8px;font-family:Georgia,serif;font-size:16.5px;font-weight:normal;overflow-wrap:break-word}
.infobox td{padding:5px 10px;vertical-align:top;border-top:1px solid var(--border-light)}
.infobox td:first-child{font-weight:bold;width:40%}
.toc{display:inline-block;border:1px solid var(--border);background:var(--surface-2);padding:12px 20px 12px 16px;margin:12px 0 18px;font-size:14px;min-width:220px}
.toc-title{text-align:center;font-weight:bold;margin-bottom:4px}
.toc ol{margin:6px 0;padding-left:22px}
.toc li{margin:2px 0}
.toc-l3{margin-left:16px}
.toc-l4{margin-left:32px}
/* Daftar artikel */
.article-list{list-style:none;padding:0;margin:0}
.article-list li{border-bottom:1px solid var(--border-light);padding:14px 2px}
.article-list li:last-child{border-bottom:0}
.article-list .t{font-size:19px;font-family:Georgia,serif;line-height:1.35}
.meta{font-size:13px;color:var(--muted)}
.excerpt{color:var(--text);margin-top:3px}
.catlinks{border:1px solid var(--border);background:var(--surface-2);padding:8px 14px;margin-top:34px;font-size:13.5px;clear:both}
/* Kotak pemberitahuan */
.notice{border:1px solid var(--notice-border);background:var(--notice-bg);padding:12px 16px;margin:16px 0;border-radius:3px}
.warn{border-color:var(--warn-border);background:var(--warn-bg)}
.error{border:1px solid var(--error-border);background:var(--error-bg);padding:12px 16px;margin:16px 0;border-radius:3px}
/* Form */
form .field{margin:14px 0}
label{display:block;font-weight:bold;margin-bottom:4px}
label.check{font-weight:normal;display:flex;gap:8px;align-items:flex-start;cursor:pointer}
label.check input{margin-top:5px;flex:none}
input[type=text],input[type=password],textarea,select{width:100%;max-width:640px;padding:9px 11px;border:1px solid var(--border);border-radius:3px;font:inherit;background:var(--surface);color:var(--text)}
input[type=file]{font:inherit;color:var(--text);max-width:100%}
textarea{max-width:100%;line-height:1.6}
button.btn{background:var(--accent);color:#fff;border:1px solid var(--accent-dark);border-radius:3px;padding:9px 20px;cursor:pointer;font:inherit;font-weight:600}
button.btn:hover{background:var(--accent-hover)}
button.plain{background:var(--surface-2);border:1px solid var(--border);border-radius:3px;padding:7px 15px;cursor:pointer;font:inherit;color:var(--text)}
button.plain:hover{background:var(--surface-3)}
details{margin:14px 0}
summary{cursor:pointer;color:var(--link)}
/* Tabel */
table.wikitable{border-collapse:collapse;margin:14px 0;background:var(--surface);font-size:14.5px}
table.wikitable th,table.wikitable td{border:1px solid var(--border);padding:7px 11px;text-align:left;vertical-align:top}
table.wikitable th{background:var(--surface-3)}
table.wikitable tr:nth-child(even) td{background:var(--surface-2)}
.tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
.tablewrap table.wikitable{margin:0}
/* Hub cards */
.hubgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;margin:16px 0}
.hubcard{border:1px solid var(--border);background:var(--surface-2);border-radius:3px;padding:14px 16px}
.hubcard .hubname{font-family:Georgia,serif;font-size:19px}
.hubcard .hubcount{font-size:12.5px;color:var(--muted);margin:2px 0 6px}
.hubcard p{margin:0;font-size:14px}
/* Aksi dashboard/artikel */
.actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:16px 0}
.actions a.btnlink{display:inline-block;border:1px solid var(--border);background:var(--surface-2);border-radius:3px;padding:7px 15px;color:var(--link)}
.actions a.btnlink:visited{color:var(--link)}
.actions a.btnlink:hover{background:var(--surface-3);text-decoration:none}
.actions a.primary{background:var(--accent);border-color:var(--accent-dark);color:#fff;font-weight:600}
.actions a.primary:visited{color:#fff}
.actions a.primary:hover{background:var(--accent-hover)}
.statline{font-size:14px;color:var(--muted);margin:6px 0 0}
/* Chat */
.chatlog{border:1px solid var(--border);background:var(--surface);margin:16px 0}
.chatmsg{display:grid;grid-template-columns:150px 150px 1fr auto;gap:12px;padding:9px 14px;border-bottom:1px solid var(--border-light);align-items:baseline}
.chatmsg:last-child{border-bottom:0}
.chatmsg:nth-child(even){background:var(--surface-2)}
.chattime{font-size:12.5px;color:var(--muted);white-space:nowrap}
.chatauthor{font-weight:600;overflow-wrap:anywhere}
.chatbody{overflow-wrap:anywhere;white-space:pre-wrap}
.chatempty{padding:14px;color:var(--muted)}
.chat-form{display:flex;gap:8px;align-items:flex-end;max-width:860px}
.chat-form .field{flex:1;margin:0}
.chat-form input[type=text]{max-width:none}
.columns{columns:2;column-gap:44px}
.footer{max-width:1320px;margin:0 auto;padding:18px 24px 28px;font-size:12.5px;color:var(--muted);border-top:1px solid var(--border-light)}
code{background:var(--surface-2);border:1px solid var(--border-light);padding:0 5px;border-radius:3px;font-size:.92em;overflow-wrap:anywhere}
pre{background:var(--surface-2);border:1px solid var(--border-light);padding:14px;overflow:auto;border-radius:3px}
pre code{border:0;background:none;padding:0}
blockquote{border-left:3px solid var(--border);margin:14px 0 14px 8px;padding:2px 0 2px 16px;color:var(--muted)}
.rank{font-size:14px}
.oauth{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}
.oauth a,.oauth span{display:inline-flex;align-items:center;gap:9px;border:1px solid var(--border);border-radius:3px;background:var(--surface-2);padding:9px 16px;color:var(--text);font-weight:600}
.oauth a:visited{color:var(--text)}
.oauth a:hover{background:var(--surface-3);text-decoration:none}
.oauth .disabled{opacity:.55;font-weight:normal}
.oauth .mark{font-family:Georgia,serif;font-size:18px;line-height:1}
.orline{display:flex;align-items:center;gap:12px;color:var(--muted);font-size:13px;margin:18px 0 4px}
.orline::before,.orline::after{content:"";flex:1;border-top:1px solid var(--border-light)}
iframe{max-width:100%}
/* Responsif */
@media(max-width:900px){
  .sidebar{display:none}
  .mobilenav{display:block}
  .wrap{padding:0}
  .main{border-left:0;border-right:0;padding:20px 18px 36px}
  .topbar{flex-wrap:wrap;gap:8px 14px;padding:10px 14px}
  .searchbox{order:3;flex-basis:100%;max-width:none;margin:0}
  .personal{margin-left:auto}
  .logo{font-size:25px}
  .tagline{display:none}
  h1{font-size:27px}
  h2{font-size:21px}
  .infobox{float:none;width:100%;margin:0 0 16px}
  .columns{columns:1}
  .toc{display:block;min-width:0}
  .chatmsg{grid-template-columns:1fr auto;gap:2px 10px}
  .chattime{grid-column:1}
  .chatauthor{grid-column:1}
  .chatbody{grid-column:1/-1}
  .chatmsg form{grid-column:2;grid-row:1}
  .chat-form{flex-direction:column;align-items:stretch}
  .chat-form button.btn{width:100%}
  input[type=text],input[type=password],select{max-width:none}
  button.btn{width:100%;padding:11px 20px}
  .actions button.plain,.actions a.btnlink{flex:1;text-align:center}
  .footer{padding:16px 18px 24px}
}
</style></head><body>
<header class="topbar"><div class="brand"><a class="logo" href="/">Azaelve</a><div class="tagline">Artikel publik, penulis pseudonim</div></div>
<form class="searchbox" action="/cari" method="get" role="search"><input name="q" placeholder="Cari artikel, tag, hub, penulis…" aria-label="Cari"><button>Cari</button></form>
<nav class="personal">${auth}</nav></header>
<nav class="mobilenav" aria-label="Navigasi"><a href="/">Utama</a><a href="/terbaru">Terbaru</a><a href="/populer">Populer</a><a href="/acak">Acak</a><a href="/hubs">Hubs</a><a href="/chat">Chat</a><a href="/dashboard">Dashboard</a><a href="/privasi">Privasi</a></nav>
<div class="wrap">
<nav class="sidebar">
<h3>Navigasi</h3><ul><li><a href="/">Halaman Utama</a></li><li><a href="/terbaru">Artikel terbaru</a></li><li><a href="/populer">Artikel populer</a></li><li><a href="/acak">Artikel acak</a></li><li><a href="/hubs">Hubs</a></li><li><a href="/chat">Chat publik</a></li></ul>
<h3>Kategori</h3><ul>${CATEGORIES.map(c=>`<li><a href="/kategori/${slugify(c)}">${esc(c)}</a></li>`).join("")}</ul>
<h3>Penulis</h3><ul><li><a href="/daftar">Buat akun samaran</a></li><li><a href="/dashboard">Dashboard</a></li><li><a href="/bookmark">Bookmark saya</a></li><li><a href="/mengikuti">Penulis diikuti</a></li></ul>
<h3>Tentang</h3><ul><li><a href="/privasi">Privasi</a></li><li><a href="/artikel/aturan-artikel-azaelve">Aturan artikel</a></li><li><a href="/artikel/cara-membuat-link-image-dengan-website-publik">Panduan link image</a></li><li><a href="/artikel/selamat-datang-di-azaelve">Tentang Azaelve</a></li></ul>
${sidebarExtra}</nav>
<main class="main">${content}</main></div>
<footer class="footer">Azaelve di azaelve.cv — tanpa email wajib, tanpa iklan, tanpa pelacak analitik. Isi artikel adalah tanggung jawab penulisnya. <a href="/privasi">Kebijakan privasi</a> · <a href="/artikel/aturan-artikel-azaelve">Aturan artikel</a></footer>
</body></html>`;
}
function html(body,status=200,headers={}){return new Response(body,{status,headers:{"content-type":"text/html; charset=utf-8","x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-frame-options":"DENY","content-security-policy":"default-src 'self'; img-src 'self' https:; style-src 'unsafe-inline'; script-src 'none'; base-uri 'self'; form-action 'self'",...headers}});}
function redirect(to,headers={}){return new Response(null,{status:303,headers:{location:to,...headers}});}
const articleSelect=`SELECT a.*,u.username AS author_name FROM articles a JOIN users u ON u.id=a.author_id`;
function articleList(rows){
  if(!rows.length)return `<p><em>Belum ada artikel di sini.</em></p>`;
  return `<ul class="article-list">${rows.map(a=>`<li><a class="t" href="/artikel/${esc(a.slug)}">${esc(a.title)}</a>
<div class="meta">${a.anonymous?"oleh <em>Anonim</em>":`oleh <a href="/penulis/${esc(a.author_name)}">${esc(a.author_name)}</a>`} · ${fmtDate(a.created_at)} · <a href="/kategori/${slugify(a.category)}">${esc(a.category)}</a> · ${a.views} kali dibaca</div>
<div class="excerpt">${esc(excerpt(a.body))}</div></li>`).join("")}</ul>`;
}
async function rateLimit(env,bucket,limit,windowSec){
  const t=now();const row=await env.DB.prepare("SELECT * FROM attempts WHERE bucket=?").bind(bucket).first();
  if(!row||t-row.window_start>windowSec){await env.DB.prepare("INSERT OR REPLACE INTO attempts(bucket,count,window_start) VALUES(?,1,?)").bind(bucket,t).run();return true;}
  if(row.count>=limit)return false;
  await env.DB.prepare("UPDATE attempts SET count=count+1 WHERE bucket=?").bind(bucket).run();return true;
}

async function homePage(env,user){
  const latest=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' ORDER BY a.created_at DESC LIMIT 12`).all()).results;
  const popular=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' ORDER BY a.views DESC,a.created_at DESC LIMIT 8`).all()).results;
  const hubs=(await env.DB.prepare("SELECT h.*,(SELECT COUNT(*) FROM articles a WHERE a.hub_slug=h.slug AND a.status='published') n FROM hubs h ORDER BY n DESC,h.name LIMIT 12").all()).results;
  const stats=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM articles WHERE status='published') articles,(SELECT COUNT(*) FROM users WHERE role!='system') authors,(SELECT COUNT(*) FROM hubs) hubs").first();
  const content=`<h1>Azaelve</h1><div class="subtitle">Ensiklopedia artikel publik dari penulis pseudonim</div>
<p class="lead"><strong>Azaelve</strong> adalah website artikel publik yang mengutamakan privasi penulis. Penulis memakai nama samaran, email tidak diminta, dan pembaca dapat mencari artikel berdasarkan kata kunci, kategori, tag, hub, atau penulis tanpa membuat akun.</p>
<div class="notice">Saat ini ada <strong>${stats.articles}</strong> artikel dari <strong>${stats.authors}</strong> penulis samaran dalam <strong>${stats.hubs}</strong> hub. <a href="/daftar">Buat akun samaran</a> untuk mulai menulis, atau <a href="/artikel/privasi-penulis-di-azaelve-yang-dilindungi-dan-batasnya">baca cara privasi bekerja</a>.</div>
<h2>Artikel terbaru</h2>${articleList(latest)}
<h2>Hubs</h2><div class="hubgrid">${hubs.map(h=>`<div class="hubcard"><a class="hubname" href="/hub/${esc(h.slug)}">${esc(h.name)}</a><div class="hubcount">${h.n} artikel</div><p>${esc(h.description)}</p></div>`).join("")}</div>`;
  const side=`<h3>Artikel populer</h3><ol class="rank">${popular.map(a=>`<li><a href="/artikel/${esc(a.slug)}">${esc(a.title)}</a></li>`).join("")}</ol>`;
  return html(layout({title:"Halaman Utama",user,content,sidebarExtra:side}));
}
async function searchPage(env,user,q){
  q=(q||"").trim().slice(0,120);
  let rows=[];
  if(q){
    const like=`%${q.replace(/[%_]/g,"")}%`;
    rows=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' AND (a.title LIKE ? OR a.body LIKE ? OR a.tags LIKE ? OR a.category LIKE ? OR a.hub_slug LIKE ? OR (a.anonymous=0 AND u.username LIKE ?))
      ORDER BY (CASE WHEN a.title LIKE ? THEN 0 WHEN a.tags LIKE ? THEN 1 ELSE 2 END),a.views DESC LIMIT 50`)
      .bind(like,like,like,like,like,like,like,like).all()).results;
  }
  const hubs=q?(await env.DB.prepare("SELECT * FROM hubs WHERE name LIKE ? OR description LIKE ? LIMIT 10").bind(`%${q}%`,`%${q}%`).all()).results:[];
  const content=`<h1>Hasil pencarian</h1><div class="subtitle">Untuk kata kunci “${esc(q)}”</div>
<form class="searchbox" action="/cari" method="get" style="max-width:640px"><input name="q" value="${esc(q)}"><button>Cari</button></form>
${hubs.length?`<h2>Hub yang cocok</h2><ul>${hubs.map(h=>`<li><a href="/hub/${esc(h.slug)}">${esc(h.name)}</a> — ${esc(h.description)}</li>`).join("")}</ul>`:""}
<h2>Artikel (${rows.length})</h2>${q?articleList(rows):"<p>Masukkan kata kunci untuk mencari.</p>"}`;
  return html(layout({title:`Pencarian ${q}`,user,content}));
}
async function articlePage(env,user,slug){
  const a=await env.DB.prepare(`${articleSelect} WHERE a.slug=?`).bind(slug).first();
  if(!a||(a.status!=="published"&&(!user||(user.id!==a.author_id&&user.role!=="admin"))))
    return html(layout({title:"Tidak ditemukan",user,content:`<h1>Artikel tidak ditemukan</h1><p>Artikel ini tidak ada atau tidak publik. <a href="/">Kembali ke halaman utama</a>.</p>`}),404);
  if(a.status==="published") await env.DB.prepare("UPDATE articles SET views=views+1 WHERE id=?").bind(a.id).run();
  const tags=a.tags?a.tags.split(",").map(t=>t.trim()).filter(Boolean):[];
  const hub=a.hub_slug?await env.DB.prepare("SELECT * FROM hubs WHERE slug=?").bind(a.hub_slug).first():null;
  const bookmarked=user?await env.DB.prepare("SELECT 1 x FROM bookmarks WHERE user_id=? AND article_id=?").bind(user.id,a.id).first():null;
  const related=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' AND a.id!=? AND (a.category=? OR a.hub_slug=?) ORDER BY a.views DESC LIMIT 5`).bind(a.id,a.category,a.hub_slug).all()).results;
  const infobox=`<table class="infobox"><tr><th colspan="2">${esc(a.title)}</th></tr>
<tr><td>Penulis</td><td>${a.anonymous?"<em>Anonim</em>":`<a href="/penulis/${esc(a.author_name)}">${esc(a.author_name)}</a>`}</td></tr>
<tr><td>Kategori</td><td><a href="/kategori/${slugify(a.category)}">${esc(a.category)}</a></td></tr>
${hub?`<tr><td>Hub</td><td><a href="/hub/${esc(hub.slug)}">${esc(hub.name)}</a></td></tr>`:""}
<tr><td>Diterbitkan</td><td>${fmtDate(a.created_at)}</td></tr>
<tr><td>Diperbarui</td><td>${fmtDate(a.updated_at)}</td></tr>
<tr><td>Dibaca</td><td>${a.views+1} kali</td></tr>
<tr><td>Status</td><td>${a.status==="published"?"Publik":esc(a.status)}</td></tr></table>`;
  const actions=user?`<div class="actions">
<form class="inline" method="post" action="/bookmark/${a.id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="plain">${bookmarked?"Hapus bookmark":"Bookmark"}</button></form>
${!a.anonymous&&user.id!==a.author_id?`<form class="inline" method="post" action="/ikuti/${a.author_id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="plain">Ikuti / berhenti mengikuti penulis</button></form>`:""}
${user.id===a.author_id?`<a class="btnlink" href="/tulis/${a.id}">Sunting artikel</a>`:""}</div>
<details><summary>Laporkan artikel ini</summary><form method="post" action="/lapor/${a.id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Alasan laporan</label><input type="text" name="reason" maxlength="300" required></div><button class="plain">Kirim laporan</button></form></details>`
  :`<p class="meta"><a href="/masuk">Masuk</a> untuk bookmark, mengikuti penulis, atau melaporkan artikel.</p>`;
  const content=`<h1>${esc(a.title)}</h1><div class="subtitle">Dari Azaelve, artikel publik pseudonim</div>
${infobox}<p>${esc(excerpt(a.body,420))}</p>${a.format==="html"?"":toc(a.body)}<div id="isi">${a.format==="html"?sandboxFrame(a.body,a.title):md(a.body)}</div>
${actions}
${related.length?`<h2>Lihat pula</h2><ul>${related.map(r=>`<li><a href="/artikel/${esc(r.slug)}">${esc(r.title)}</a></li>`).join("")}</ul>`:""}
<div class="catlinks">Kategori: <a href="/kategori/${slugify(a.category)}">${esc(a.category)}</a>${tags.length?" · Tag: "+tags.map(t=>`<a href="/tag/${encodeURIComponent(t)}">${esc(t)}</a>`).join(" · "):""}</div>`;
  return html(layout({title:a.title,user,content,desc:excerpt(a.body,160)}));
}
async function listPage(env,user,title,subtitle,rows){
  return html(layout({title,user,content:`<h1>${esc(title)}</h1><div class="subtitle">${esc(subtitle)}</div>${articleList(rows)}`}));
}
async function hubsPage(env,user){
  const hubs=(await env.DB.prepare("SELECT h.*,(SELECT COUNT(*) FROM articles a WHERE a.hub_slug=h.slug AND a.status='published') n FROM hubs h ORDER BY h.name").all()).results;
  const content=`<h1>Hubs</h1><div class="subtitle">Ruang topik untuk mengelompokkan artikel</div>
<div class="hubgrid">${hubs.map(h=>`<div class="hubcard"><a class="hubname" href="/hub/${esc(h.slug)}">${esc(h.name)}</a><div class="hubcount">${h.n} artikel</div><p>${esc(h.description)}</p></div>`).join("")}</div>
${user?`<h2>Buat hub baru</h2><form method="post" action="/hubs"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Nama hub</label><input type="text" name="name" maxlength="60" required></div>
<div class="field"><label>Keterangan</label><input type="text" name="description" maxlength="240"></div>
<button class="btn">Buat hub</button></form>`:`<p><a href="/masuk">Masuk</a> untuk membuat hub.</p>`}`;
  return html(layout({title:"Hubs",user,content}));
}
async function hubPage(env,user,slug){
  const h=await env.DB.prepare("SELECT * FROM hubs WHERE slug=?").bind(slug).first();
  if(!h)return html(layout({title:"Hub tidak ditemukan",user,content:"<h1>Hub tidak ditemukan</h1>"}),404);
  const rows=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' AND a.hub_slug=? ORDER BY a.created_at DESC LIMIT 50`).bind(slug).all()).results;
  return html(layout({title:h.name,user,content:`<h1>Hub: ${esc(h.name)}</h1><div class="subtitle">${esc(h.description)}</div>${articleList(rows)}`}));
}
async function authorPage(env,user,username){
  const author=await env.DB.prepare("SELECT id,username,bio,display_name,website,location,created_at,role FROM users WHERE username=? AND role!='system'").bind(username).first();
  if(!author)return html(layout({title:"Penulis tidak ditemukan",user,content:"<h1>Penulis tidak ditemukan</h1>"}),404);
  const rows=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' AND a.author_id=? AND a.anonymous=0 ORDER BY a.created_at DESC LIMIT 300`).bind(author.id).all()).results;
  const followers=await env.DB.prepare("SELECT COUNT(*) n FROM follows WHERE author_id=?").bind(author.id).first();
  const infobox=`<table class="infobox"><tr><th colspan="2">${esc(author.username)}</th></tr>
<tr><td>Nama samaran</td><td>${esc(author.username)}</td></tr><tr><td>Bergabung</td><td>${fmtDate(author.created_at)}</td></tr>
<tr><td>Artikel publik</td><td>${rows.length}</td></tr><tr><td>Pengikut</td><td>${followers.n}</td></tr>
${author.display_name?`<tr><td>Nama tampil</td><td>${esc(author.display_name)}</td></tr>`:""}
${author.location?`<tr><td>Lokasi</td><td>${esc(author.location)}</td></tr>`:""}
${author.website?`<tr><td>Situs</td><td><a href="${esc(author.website)}" rel="nofollow noopener noreferrer" target="_blank">${esc(author.website)}</a></td></tr>`:""}</table>`;
  const content=`<h1>Penulis: ${esc(author.username)}</h1><div class="subtitle">Profil pseudonim — identitas asli tidak ditampilkan</div>
${infobox}<p>${esc(author.bio||"Penulis ini belum menulis bio.")}</p>
${user&&user.id!==author.id?`<form method="post" action="/ikuti/${author.id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="plain">Ikuti / berhenti mengikuti</button></form>`:""}
<h2>Artikel</h2>${articleList(rows)}`;
  return html(layout({title:`Penulis ${author.username}`,user,content}));
}
function authPage(env,user,mode,error=""){
  const isReg=mode==="daftar";
  const content=`<h1>${isReg?"Buat akun samaran":"Masuk"}</h1><div class="subtitle">${isReg?"Email opsional, tanpa nama asli":"Username samaran atau email terverifikasi"}</div>
${error?`<div class="error">${esc(error)}</div>`:""}
${oauthButtons(env)}
${isReg?`<div class="notice">Pilih username yang tidak terhubung dengan identitas aslimu. Kode pemulihan akan ditampilkan <strong>sekali</strong> setelah pendaftaran; simpan baik-baik Email opsional bisa ditambah untuk login dan reset kata sandi.</div>`:""}
<form method="post" action="/${mode}">
<div class="field"><label>${isReg?"Username samaran":"Username samaran atau email"}</label><input type="text" name="username" ${isReg?'pattern="[A-Za-z0-9_]{3,30}"':""} required autocomplete="username"></div>
${isReg?`<div class="field"><label>Email (opsional, untuk login & reset kata sandi)</label><input type="email" name="email" autocomplete="email"></div>`:""}
<div class="field"><label>Kata sandi</label><input type="password" name="password" minlength="10" required autocomplete="${isReg?"new-password":"current-password"}"></div>
${isReg?`<div class="field"><label>Kode klaim admin (khusus pemilik situs, boleh kosong)</label><input type="password" name="admin_claim" autocomplete="off"></div>`:""}
<button class="btn">${isReg?"Buat akun":"Masuk"}</button></form>
<p>${isReg?`Sudah punya akun? <a href="/masuk">Masuk</a>`:`Belum punya akun? <a href="/daftar">Buat akun samaran</a> · <a href="/lupa-password">Lupa kata sandi?</a>`}</p>`;
  return html(layout({title:isReg?"Buat akun":"Masuk",user,content}),error?400:200);
}
async function makeSession(env,userId){
  const token=randToken(32),csrf=randToken(18);
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,csrf,expires_at) VALUES(?,?,?,?)").bind(await sha256(token),userId,csrf,now()+60*60*24*30).run();
  return `zl_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60*60*24*30}`;
}
async function dashboardPage(env,user){
  if(!user)return redirect("/masuk");
  const mine=(await env.DB.prepare("SELECT * FROM articles WHERE author_id=? ORDER BY updated_at DESC").bind(user.id).all()).results;
  const stats=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM bookmarks WHERE user_id=?) bookmarks,(SELECT COUNT(*) FROM follows WHERE user_id=?) following,(SELECT COUNT(*) FROM follows WHERE author_id=?) followers").bind(user.id,user.id,user.id).first();
  const reports=user.role==="admin"?(await env.DB.prepare("SELECT r.*,a.title,a.slug FROM reports r JOIN articles a ON a.id=r.article_id WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 50").all()).results:[];
  const content=`<h1>Dashboard ${esc(user.username)}</h1><div class="subtitle">Ruang penulis pseudonim${user.role==="admin"?" · admin":""}</div>
<table class="infobox"><tr><th colspan="2">${esc(user.username)}</th></tr>
<tr><td>Artikel</td><td>${mine.length}</td></tr><tr><td>Bookmark</td><td>${stats.bookmarks}</td></tr>
<tr><td>Mengikuti</td><td>${stats.following} penulis</td></tr><tr><td>Pengikut</td><td>${stats.followers}</td></tr></table>
<div class="actions"><a class="btnlink primary" href="/tulis">Tulis artikel baru</a><a class="btnlink" href="/bookmark">Bookmark</a><a class="btnlink" href="/mengikuti">Penulis diikuti</a><a class="btnlink" href="/penulis/${esc(user.username)}">Profil publik</a><a class="btnlink" href="/ekspor">Ekspor data (JSON)</a></div>
<h2>Artikel saya</h2>
${mine.length?`<div class="tablewrap"><table class="wikitable"><tr><th>Judul</th><th>Status</th><th>Anonim</th><th>Dibaca</th><th>Aksi</th></tr>
${mine.map(a=>`<tr><td><a href="/artikel/${esc(a.slug)}">${esc(a.title)}</a></td><td>${esc(a.status)}</td><td>${a.anonymous?"Ya":"Tidak"}</td><td>${a.views}</td>
<td><a href="/tulis/${a.id}">Sunting</a> · <form class="inline" method="post" action="/artikel/${a.id}/hapus" onsubmit="return confirm('Hapus artikel ini permanen?')"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="linkbtn">Hapus</button></form></td></tr>`).join("")}</table></div>`:"<p>Belum ada artikel. <a href='/tulis'>Tulis yang pertama</a>.</p>"}
<h2>Login Google / GitHub</h2>
<p class="meta">Hubungkan akun Google/GitHub agar bisa masuk tanpa kata sandi. Yang disimpan hanya hash ID penyedia, bukan email atau nama asli.</p>
<div class="oauth">${["google","github"].map(pr=>oauthReady(env,pr)
  ? `<a href="/auth/${pr}?link=1"><span class="mark">${OAUTH[pr].mark}</span> Hubungkan ${OAUTH[pr].label}</a>`
  : `<span class="disabled"><span class="mark">${OAUTH[pr].mark}</span> ${OAUTH[pr].label} (belum aktif)</span>`).join("")}</div>
<h2>Email login & reset kata sandi</h2>
${user.email_verified_at?`<p class="meta">Email terverifikasi terhubung: <strong>${maskEmail(await decryptEmail(env,user.email_enc))}</strong>. Email tidak ditampilkan publik. Kamu bisa masuk memakai email ini dan meminta kode reset sekali pakai lewat halaman lupa kata sandi.</p>
<form method="post" action="/email/hapus"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="plain">Hapus email dari akun</button></form>`
:`<p class="meta">Email bersifat opsional dan tidak ditampilkan publik. Setelah terverifikasi, email bisa dipakai untuk masuk dan reset kata sandi dengan kode sekali pakai.</p>`}
${emailReady(env)?`<form method="post" action="/email"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>${user.email_verified_at?"Ganti email":"Tambah email"}</label><input type="email" name="email" required autocomplete="email"></div>
<button class="plain">Kirim kode verifikasi</button></form>
<form method="post" action="/email/verifikasi"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Kode verifikasi dari email</label><input type="text" name="code" inputmode="numeric" pattern="[0-9]{8}" required autocomplete="one-time-code"></div>
<button class="btn">Verifikasi email</button></form>`
:`<p class="meta">Pengiriman email belum aktif karena pemilik situs belum memasang Resend.</p>`}
<h2>Kode pemulihan</h2>
<p class="meta">Kode pemulihan dipakai di halaman <a href="/lupa-password">lupa kata sandi</a>. Membuat kode baru membatalkan kode lama.</p>
<form method="post" action="/kode-pemulihan"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<button class="plain">Buat kode pemulihan baru</button></form>
<h2>Profil</h2><form method="post" action="/profil"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Nama tampil (samaran)</label><input type="text" name="display_name" maxlength="60" value="${esc(user.display_name||"")}"></div>
<div class="field"><label>Lokasi (opsional, umum saja)</label><input type="text" name="location" maxlength="80" value="${esc(user.location||"")}"></div>
<div class="field"><label>Situs web (https://…)</label><input type="text" name="website" maxlength="200" value="${esc(user.website||"")}"></div>
<div class="field"><label>Bio publik (jangan tulis identitas asli)</label><textarea name="bio" rows="3" maxlength="500">${esc(user.bio||"")}</textarea></div>
<button class="btn">Simpan bio</button></form>
${user.role==="admin"?`<h2>Moderasi — laporan terbuka (${reports.length})</h2>
${reports.length?`<div class="tablewrap"><table class="wikitable"><tr><th>Artikel</th><th>Alasan</th><th>Aksi</th></tr>${reports.map(r=>`<tr><td><a href="/artikel/${esc(r.slug)}">${esc(r.title)}</a></td><td>${esc(r.reason)}</td>
<td><form class="inline" method="post" action="/moderasi/${r.id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<button class="plain" name="action" value="hide">Sembunyikan artikel</button> <button class="plain" name="action" value="dismiss">Abaikan laporan</button></form></td></tr>`).join("")}</table></div>`:"<p>Tidak ada laporan terbuka.</p>"}`:""}
<h2>Zona berbahaya</h2><div class="warn notice">Menghapus akun menghapus artikel, bookmark, dan hubungan follow milikmu secara permanen.</div>
<form method="post" action="/hapus-akun"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Ketik username untuk konfirmasi</label><input type="text" name="confirm" required></div>
<button class="plain">Hapus akun saya permanen</button></form>`;
  return html(layout({title:"Dashboard",user,content}));
}
async function editorPage(env,user,id){
  if(!user)return redirect("/masuk");
  let a=null;
  if(id){a=await env.DB.prepare("SELECT * FROM articles WHERE id=? AND author_id=?").bind(id,user.id).first();if(!a)return html(layout({title:"Tidak ditemukan",user,content:"<h1>Artikel tidak ditemukan</h1>"}),404);}
  const hubs=(await env.DB.prepare("SELECT * FROM hubs ORDER BY name").all()).results;
  const content=`<h1>${a?"Sunting artikel":"Tulis artikel baru"}</h1><div class="subtitle">Markdown sederhana: ## subjudul, **tebal**, *miring*, - daftar, &gt; kutipan</div>
${a?"":`<div class="notice"><strong>Impor dari file:</strong> unggah .md, .txt, .html, .css, atau .js (maks 200 KB) untuk dijadikan draf artikel.
<form method="post" action="/impor" enctype="multipart/form-data"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<input type="file" name="file" accept=".md,.markdown,.txt,.html,.htm,.css,.js" required> <button class="plain">Impor sebagai draf</button></form></div>`}
<form method="post" action="/tulis${a?"/"+a.id:""}"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Judul</label><input type="text" name="title" maxlength="160" required value="${esc(a?.title||"")}"></div>
<div class="field"><label>Kategori</label><select name="category">${CATEGORIES.map(c=>`<option ${a?.category===c?"selected":""}>${esc(c)}</option>`).join("")}</select></div>
<div class="field"><label>Hub</label><select name="hub_slug"><option value="">— tanpa hub —</option>${hubs.map(h=>`<option value="${esc(h.slug)}" ${a?.hub_slug===h.slug?"selected":""}>${esc(h.name)}</option>`).join("")}</select></div>
<div class="field"><label>Tag (pisahkan koma, maks 8)</label><input type="text" name="tags" maxlength="200" value="${esc(a?.tags||"")}" placeholder="privasi, panduan, anime"></div>
<div class="field"><label>Format isi</label><select name="format">
<option value="markdown" ${a?.format!=="html"?"selected":""}>Markdown / teks (aman, dirender server)</option>
<option value="html" ${a?.format==="html"?"selected":""}>HTML + CSS + JavaScript (sandbox terisolasi)</option></select>
<div class="meta">Mode HTML menjalankan kode hanya di iframe sandbox tanpa akses sesi/cookie/jaringan. Semua script eksternal, termasuk Three.js, ditolak; tulis JavaScript inline. Gambar wajib berupa link image https:// dengan teks alternatif; baca <a href="/artikel/aturan-artikel-azaelve">aturan artikel</a> dan <a href="/artikel/cara-membuat-link-image-dengan-website-publik">panduan link image</a>.</div></div>
<div class="field"><label>Isi artikel</label><textarea name="body" rows="24" maxlength="60000" required placeholder="Tulis ringkasan pembuka…&#10;&#10;## Bagian pertama&#10;Isi…">${esc(a?.body||"")}</textarea></div>
<div class="field"><label class="check"><input type="checkbox" name="anonymous" value="1" ${a?.anonymous?"checked":""}> Terbitkan sebagai Anonim (username tidak ditampilkan)</label></div>
<div class="field"><label>Status</label><select name="status"><option value="published" ${a?.status==="published"?"selected":""}>Publik</option><option value="draft" ${a?.status==="draft"?"selected":""}>Draf</option></select></div>
<button class="btn">${a?"Simpan perubahan":"Terbitkan"}</button></form>`;
  return html(layout({title:a?"Sunting artikel":"Tulis artikel",user,content}));
}


async function chatPage(env,user){
  const msgs=(await env.DB.prepare("SELECT c.*,u.username FROM chat_messages c JOIN users u ON u.id=c.user_id ORDER BY c.id DESC LIMIT 100").all()).results.reverse();
  const content=`<h1>Chat publik</h1><div class="subtitle">Ruang obrolan pseudonim — jangan bagikan data pribadi</div>
<meta http-equiv="refresh" content="30">
<div class="chatlog">
${msgs.map(m=>`<div class="chatmsg"><span class="chattime">${new Date(m.created_at*1000).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</span>
<a class="chatauthor" href="/penulis/${esc(m.username)}">${esc(m.username)}</a><span class="chatbody">${esc(m.body)}</span>
${user&&user.role==="admin"?`<form method="post" action="/chat/${m.id}/hapus"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="linkbtn">Hapus</button></form>`:""}</div>`).join("")||'<div class="chatempty"><em>Belum ada pesan. Jadilah yang pertama menyapa.</em></div>'}
</div>
${user?`<form class="chat-form" method="post" action="/chat"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Pesan sebagai ${esc(user.username)}</label><input type="text" name="body" maxlength="500" required placeholder="Tulis pesan…" autocomplete="off"></div>
<button class="btn">Kirim</button></form>`:`<p><a href="/masuk">Masuk</a> untuk ikut chat. Membaca chat tidak perlu akun.</p>`}`;
  return html(layout({title:"Chat publik",user,content}));
}
export default {
  async fetch(req,env){
    const url=new URL(req.url),path=url.pathname;
    let user=null;
    try{
      await ensureDB(env);
      user=await currentUser(req,env);
      if(req.method==="GET"){
        if(path==="/")return homePage(env,user);
        if(path==="/cari")return searchPage(env,user,url.searchParams.get("q")||"");
        if(path==="/terbaru"){const r=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' ORDER BY a.created_at DESC LIMIT 50`).all()).results;return listPage(env,user,"Artikel terbaru","50 artikel publik terakhir",r);}
        if(path==="/populer"){const r=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' ORDER BY a.views DESC LIMIT 50`).all()).results;return listPage(env,user,"Artikel populer","Paling banyak dibaca",r);}
        if(path==="/acak"){const a=await env.DB.prepare("SELECT slug FROM articles WHERE status='published' ORDER BY RANDOM() LIMIT 1").first();return redirect(a?`/artikel/${a.slug}`:"/");}
        if(path.startsWith("/artikel/")){const slug=decodeURIComponent(path.slice(9));if(slug.includes("zlapors"))return redirect(`/artikel/${slug.replaceAll("zlapors","azaelve")}`);return articlePage(env,user,slug);}
        if(path.startsWith("/kategori/")){const slug=decodeURIComponent(path.slice(10));const cat=CATEGORIES.find(c=>slugify(c)===slug)||slug;
          const r=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' AND a.category=? ORDER BY a.created_at DESC LIMIT 50`).bind(cat).all()).results;
          return listPage(env,user,`Kategori: ${cat}`,`Artikel dalam kategori ${cat}`,r);}
        if(path.startsWith("/tag/")){const tag=decodeURIComponent(path.slice(5));
          const r=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' AND (','||REPLACE(a.tags,' ','')||',') LIKE ? ORDER BY a.created_at DESC LIMIT 50`).bind(`%,${tag},%`).all()).results;
          return listPage(env,user,`Tag: ${tag}`,`Artikel bertag ${tag}`,r);}
        if(path==="/hubs")return hubsPage(env,user);
        if(path==="/chat")return chatPage(env,user);
        if(path.startsWith("/hub/"))return hubPage(env,user,decodeURIComponent(path.slice(5)));
        if(path.startsWith("/penulis/"))return authorPage(env,user,decodeURIComponent(path.slice(9)));
        if(path==="/auth/google")return oauthStart(env,"google",url,user);
        if(path==="/auth/github")return oauthStart(env,"github",url,user);
        if(path==="/auth/google/callback")return oauthCallback(env,"google",url,req,user);
        if(path==="/auth/github/callback")return oauthCallback(env,"github",url,req,user);
        if(path==="/auth/selesai")return user?redirect("/dashboard"):oauthFinishPage(env,req,user);
        if(path==="/lupa-password")return user?redirect("/dashboard"):forgotPage(env,user);
        if(path==="/masuk")return user?redirect("/dashboard"):authPage(env,user,"masuk");
        if(path==="/daftar")return user?redirect("/dashboard"):authPage(env,user,"daftar");
        if(path==="/dashboard")return dashboardPage(env,user);
        if(path==="/tulis")return editorPage(env,user,null);
        const em=path.match(/^\/tulis\/(\d+)$/);if(em)return editorPage(env,user,+em[1]);
        if(path==="/bookmark"){if(!user)return redirect("/masuk");
          const r=(await env.DB.prepare(`${articleSelect} JOIN bookmarks b ON b.article_id=a.id WHERE b.user_id=? AND a.status='published' ORDER BY a.created_at DESC`).bind(user.id).all()).results;
          return listPage(env,user,"Bookmark saya","Artikel yang kamu simpan",r);}
        if(path==="/mengikuti"){if(!user)return redirect("/masuk");
          const authors=(await env.DB.prepare("SELECT u.username,u.bio FROM follows f JOIN users u ON u.id=f.author_id WHERE f.user_id=? ORDER BY u.username").bind(user.id).all()).results;
          const r=(await env.DB.prepare(`${articleSelect} JOIN follows f ON f.author_id=a.author_id WHERE f.user_id=? AND a.status='published' AND a.anonymous=0 ORDER BY a.created_at DESC LIMIT 50`).bind(user.id).all()).results;
          return html(layout({title:"Penulis diikuti",user,content:`<h1>Penulis diikuti</h1><div class="subtitle">${authors.length} penulis</div>
          <ul>${authors.map(a=>`<li><a href="/penulis/${esc(a.username)}">${esc(a.username)}</a> — ${esc(a.bio||"")}</li>`).join("")||"<li>Belum mengikuti siapa pun.</li>"}</ul>
          <h2>Artikel terbaru dari mereka</h2>${articleList(r)}`}));}
        if(path==="/privasi")return html(layout({title:"Privasi",user,content:`<h1>Kebijakan privasi Azaelve</h1><div class="subtitle">Ditulis apa adanya, termasuk batasnya</div>
<h2>Data yang dikumpulkan</h2><ul><li>Username samaran, hash kata sandi (PBKDF2), hash kode pemulihan, bio yang kamu tulis, dan bila kamu menambahkannya: email terenkripsi untuk login/reset (tidak ditampilkan publik).</li>
<li>Artikel, draf, bookmark, follow, dan laporan yang kamu buat.</li><li>Sesi login (hash token) agar kamu tetap masuk.</li><li>Bila kamu menghubungkan Google/GitHub: hash ID akun penyedia saja, tanpa email dan tanpa nama asli.</li></ul>
<h2>Data yang tidak dikumpulkan aplikasi</h2><ul><li>Nama asli, email, nomor telepon — tidak diminta.</li>
<li>Alamat IP pembaca/penulis — tidak disimpan aplikasi.</li><li>Analitik, iklan, dan pelacak pihak ketiga — tidak dipasang.</li></ul>
<h2>Batas kejujuran</h2><p>Hosting dan jaringan (Cloudflare) memproses metadata koneksi untuk mengantarkan halaman dan keamanan; itu di luar kendali aplikasi. Artikel anonim tidak menampilkan username ke publik, tetapi tetap terhubung ke akun di basis data untuk penyuntingan dan moderasi. Isi tulisan dapat mengungkap identitas bila penulis memasukkan detail pribadi.</p>
<h2>Hak penulis</h2><p>Kamu dapat mengekspor datamu dari dashboard, menghapus artikel, dan menghapus akun beserta datanya secara permanen.</p>`}));
        if(path==="/ekspor"){if(!user)return redirect("/masuk");
          const articles=(await env.DB.prepare("SELECT slug,title,body,category,tags,hub_slug,anonymous,status,created_at,updated_at FROM articles WHERE author_id=?").bind(user.id).all()).results;
          return new Response(JSON.stringify({username:user.username,bio:user.bio,articles},null,2),{headers:{"content-type":"application/json","content-disposition":"attachment; filename=azaelve-ekspor.json"}});}
        if(path==="/api/cari"){const q=(url.searchParams.get("q")||"").slice(0,120);const like=`%${q}%`;
          const r=q?(await env.DB.prepare("SELECT slug,title,category,tags,views,created_at FROM articles WHERE status='published' AND (title LIKE ? OR body LIKE ? OR tags LIKE ?) ORDER BY views DESC LIMIT 50").bind(like,like,like).all()).results:[];
          return Response.json({q,results:r});}
        if(path==="/favicon.svg")return new Response("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='white'/><text x='50' y='72' font-size='72' text-anchor='middle' font-family='Georgia'>A</text></svg>",{headers:{"content-type":"image/svg+xml","x-content-type-options":"nosniff","cache-control":"public, max-age=86400"}});
        if(path==="/robots.txt")return new Response("User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /tulis\nSitemap: https://azaelve.cv/sitemap.xml\n",{headers:{"content-type":"text/plain"}});
        if(path==="/sitemap.xml"){const rows=(await env.DB.prepare("SELECT slug,updated_at FROM articles WHERE status='published' ORDER BY updated_at DESC LIMIT 5000").all()).results;
          const hubs=(await env.DB.prepare("SELECT slug FROM hubs").all()).results;
          const urls=[`/`,`/hubs`,...hubs.map(h=>`/hub/${h.slug}`),...rows.map(a=>`/artikel/${a.slug}`)];
          return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u=>`<url><loc>https://azaelve.cv${esc(u)}</loc></url>`).join("")}</urlset>`,{headers:{"content-type":"application/xml"}});}
      }
      if(req.method==="POST"){
        const form=await req.formData();
        const needCsrf=()=>user&&timingEq(form.get("csrf")||"",user.csrf);
        if(path==="/daftar"){
          const username=String(form.get("username")||"").trim(),password=String(form.get("password")||"");
          if(!/^[A-Za-z0-9_]{3,30}$/.test(username))return authPage(env,user,"daftar","Username harus 3–30 karakter huruf, angka, atau garis bawah.");
          if(password.length<10)return authPage(env,user,"daftar","Kata sandi minimal 10 karakter.");
          if(!(await rateLimit(env,`reg:${username.toLowerCase()}`,5,3600)))return authPage(env,user,"daftar","Terlalu banyak percobaan. Coba lagi nanti.");
          const exists=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(username).first();
          if(exists)return authPage(env,user,"daftar","Username sudah dipakai. Pilih nama samaran lain.");
          const salt=randToken(16),recovery=randToken(18);
          const role=await adminClaimRole(env,String(form.get("admin_claim")||""));
          if(username.toLowerCase()==="azaelve"&&role!=="admin")return authPage(env,user,"daftar","Username Azaelve direservasi untuk pemilik situs. Isi kode klaim admin yang benar untuk memakainya.");
          const res=await env.DB.prepare("INSERT INTO users(username,pass_hash,salt,recovery_hash,role,created_at) VALUES(?,?,?,?,?,?)")
            .bind(username,await hashPass(password,salt),salt,await sha256(recovery),role,now()).run();
          await consumeAdminClaim(env,role);
          const regEmail=normEmail(form.get("email"));
          let emailNote="";
          if(regEmail){
            if(!validEmail(regEmail))emailNote="Email yang dimasukkan tidak valid, jadi tidak disimpan. Kamu bisa menambah email dari dashboard.";
            else if(!emailReady(env))emailNote="Pengiriman email belum aktif, jadi email belum disimpan. Tambahkan lagi dari dashboard setelah aktif.";
            else{
              const taken=await env.DB.prepare("SELECT id FROM users WHERE email_hash=?").bind(await sha256(regEmail)).first();
              if(taken)emailNote="Email itu sudah terhubung ke akun lain, jadi tidak disimpan.";
              else{
                await env.DB.prepare("UPDATE users SET pending_email_hash=?,pending_email_enc=? WHERE id=?")
                  .bind(await sha256(regEmail),await encryptEmail(env,regEmail),res.meta.last_row_id).run();
                emailNote=await issueEmailCode(env,res.meta.last_row_id,regEmail,"verify")
                  ?"Kode verifikasi email sudah dikirim. Masukkan kode itu di dashboard agar email bisa dipakai login dan reset kata sandi."
                  :"Kode verifikasi gagal dikirim. Coba tambah email lagi dari dashboard.";
              }
            }
          }
          const cookie=await makeSession(env,res.meta.last_row_id);
          const content=`<h1>Akun ${esc(username)} dibuat</h1><div class="subtitle">Simpan kode pemulihan ini sekarang</div>
<div class="warn notice"><strong>Kode pemulihan (ditampilkan sekali):</strong><br><code style="font-size:18px">${esc(recovery)}</code><br>
Simpan kode ini juga bila kamu memakai email. Jangan bagikan ke siapa pun.</div>${emailNote?`<div class="notice">${esc(emailNote)}</div>`:""}
<p><a href="/tulis">Tulis artikel pertama</a> · <a href="/dashboard">Ke dashboard</a></p>`;
          return html(layout({title:"Akun dibuat",user:{username,csrf:""},content}),200,{"set-cookie":cookie});
        }
        if(path==="/masuk"){
          const username=String(form.get("username")||"").trim(),password=String(form.get("password")||"");
          if(!(await rateLimit(env,`login:${username.toLowerCase()}`,10,900)))return authPage(env,user,"masuk","Terlalu banyak percobaan masuk. Tunggu 15 menit.");
          const row=username.includes("@")
            ? await env.DB.prepare("SELECT * FROM users WHERE email_hash=? AND email_verified_at IS NOT NULL").bind(await sha256(normEmail(username))).first()
            : await env.DB.prepare("SELECT * FROM users WHERE username=? COLLATE NOCASE").bind(username).first();
          if(!row||row.banned||!timingEq(await hashPass(password,row.salt),row.pass_hash))return authPage(env,user,"masuk","Username/email atau kata sandi salah.");
          return redirect("/dashboard",{"set-cookie":await makeSession(env,row.id)});
        }
        if(path==="/lupa-password/email"){
          const email=normEmail(form.get("email"));
          const generic="Bila email itu terverifikasi dan terhubung ke akun, kode reset sekali pakai sudah dikirim. Kode berlaku 10 menit.";
          if(!emailReady(env))return forgotPage(env,user,"Reset lewat email belum aktif.");
          if(validEmail(email)&&await rateLimit(env,`emailreset:${await sha256(email)}`,5,900)){
            const row=await env.DB.prepare("SELECT * FROM users WHERE email_hash=? AND email_verified_at IS NOT NULL AND banned=0").bind(await sha256(email)).first();
            if(row)await issueEmailCode(env,row.id,email,"reset");
          }
          return forgotPage(env,user,"",generic);
        }
        if(path==="/lupa-password/kode"){
          const email=normEmail(form.get("email")),code=String(form.get("code")||"").trim(),password=String(form.get("password")||"");
          if(password.length<10)return forgotPage(env,user,"Kata sandi baru minimal 10 karakter.");
          if(!(await rateLimit(env,`emailresetcode:${await sha256(email)}`,10,900)))return forgotPage(env,user,"Terlalu banyak percobaan. Tunggu 15 menit.");
          const row=validEmail(email)?await env.DB.prepare("SELECT * FROM users WHERE email_hash=? AND email_verified_at IS NOT NULL").bind(await sha256(email)).first():null;
          if(!row||row.banned||!(await checkEmailCode(env,row.id,"reset",code)))
            return forgotPage(env,user,"Email atau kode reset salah, kedaluwarsa, atau sudah dipakai.");
          const salt=randToken(16);
          await env.DB.prepare("UPDATE users SET pass_hash=?,salt=? WHERE id=?").bind(await hashPass(password,salt),salt,row.id).run();
          await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(row.id).run();
          return redirect("/dashboard",{"set-cookie":await makeSession(env,row.id)});
        }
        if(path==="/lupa-password"){
          const username=String(form.get("username")||"").trim();
          const recovery=String(form.get("recovery")||"").trim();
          const password=String(form.get("password")||"");
          if(password.length<10)return forgotPage(env,user,"Kata sandi baru minimal 10 karakter.");
          if(!(await rateLimit(env,`recover:${username.toLowerCase()}`,5,900)))return forgotPage(env,user,"Terlalu banyak percobaan pemulihan. Tunggu 15 menit.");
          const row=await env.DB.prepare("SELECT * FROM users WHERE username=? COLLATE NOCASE").bind(username).first();
          if(!row||row.banned||!row.recovery_hash||!timingEq(await sha256(recovery),row.recovery_hash))
            return forgotPage(env,user,"Username atau kode pemulihan salah.");
          const salt=randToken(16),newRecovery=randToken(18);
          await env.DB.prepare("UPDATE users SET pass_hash=?,salt=?,recovery_hash=? WHERE id=?")
            .bind(await hashPass(password,salt),salt,await sha256(newRecovery),row.id).run();
          await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(row.id).run();
          const cookie=await makeSession(env,row.id);
          const content=`<h1>Kata sandi diganti</h1><div class="subtitle">Simpan kode pemulihan baru ini sekarang</div>
<div class="warn notice"><strong>Kode pemulihan baru (ditampilkan sekali):</strong><br><code style="font-size:18px">${esc(newRecovery)}</code><br>
Kode lama sudah tidak berlaku. Semua sesi login lama telah dikeluarkan.</div>
<p><a href="/dashboard">Ke dashboard</a></p>`;
          return html(layout({title:"Kata sandi diganti",user:{username:row.username,csrf:""},content}),200,{"set-cookie":cookie});
        }
        if(path==="/auth/selesai"){
          const pending=cookieVal(req,"zl_oauth_pending");
          const row=pending?await env.DB.prepare("SELECT * FROM oauth_pending WHERE token_hash=? AND expires_at>?").bind(await sha256(pending),now()).first():null;
          if(!row)return html(layout({title:"Sesi login kedaluwarsa",user,content:"<h1>Sesi login kedaluwarsa</h1><p><a href='/masuk'>Masuk lagi</a></p>"}),400);
          const username=String(form.get("username")||"").trim(),password=String(form.get("password")||"");
          if(!/^[A-Za-z0-9_]{3,30}$/.test(username))return oauthFinishPage(env,req,user,"Username harus 3–30 karakter huruf, angka, atau garis bawah.");
          if(password&&password.length<10)return oauthFinishPage(env,req,user,"Kata sandi minimal 10 karakter, atau kosongkan.");
          const exists=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(username).first();
          if(exists)return oauthFinishPage(env,req,user,"Username sudah dipakai. Pilih nama samaran lain.");
          const salt=randToken(16),recovery=randToken(18);
          const role=await adminClaimRole(env,String(form.get("admin_claim")||""));
          if(username.toLowerCase()==="azaelve"&&role!=="admin")return oauthFinishPage(env,req,user,"Username Azaelve direservasi untuk pemilik situs. Isi kode klaim admin yang benar untuk memakainya.");
          const res=await env.DB.prepare("INSERT INTO users(username,pass_hash,salt,recovery_hash,role,created_at) VALUES(?,?,?,?,?,?)")
            .bind(username,await hashPass(password||randToken(32),salt),salt,await sha256(recovery),role,now()).run();
          await env.DB.prepare("INSERT INTO oauth_accounts(provider,provider_id_hash,user_id,created_at) VALUES(?,?,?,?)")
            .bind(row.provider,row.provider_id_hash,res.meta.last_row_id,now()).run();
          await env.DB.prepare("DELETE FROM oauth_pending WHERE token_hash=?").bind(await sha256(pending)).run();
          await consumeAdminClaim(env,role);
          const cookie=await makeSession(env,res.meta.last_row_id);
          const content=`<h1>Akun ${esc(username)} dibuat</h1><div class="subtitle">Simpan kode pemulihan ini sekarang</div>
<div class="warn notice"><strong>Kode pemulihan (ditampilkan sekali):</strong><br><code style="font-size:18px">${esc(recovery)}</code><br>
Kode ini untuk halaman lupa kata sandi. Jangan bagikan ke siapa pun.</div>
<p><a href="/tulis">Tulis artikel pertama</a> · <a href="/dashboard">Ke dashboard</a></p>`;
          return new Response(layout({title:"Akun dibuat",user:{username,csrf:""},content}),
            {status:200,headers:{"content-type":"text/html; charset=utf-8","x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-frame-options":"DENY",
            "content-security-policy":"default-src 'self'; img-src 'self' https:; style-src 'unsafe-inline'; script-src 'none'; base-uri 'self'; form-action 'self'",
            "set-cookie":[cookie,"zl_oauth_pending=; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]}});
        }
        if(!user)return redirect("/masuk");
        if(!needCsrf())return html(layout({title:"Ditolak",user,content:"<h1>Permintaan ditolak</h1><p>Token keamanan tidak cocok. Muat ulang halaman dan coba lagi.</p>"}),403);
        if(path==="/email"){
          if(!emailReady(env))return html(layout({title:"Email belum aktif",user,content:"<h1>Email belum aktif</h1><p>Pemilik situs belum memasang Resend.</p><p><a href='/dashboard'>Dashboard</a></p>"}),503);
          const email=normEmail(form.get("email"));
          if(!validEmail(email))return html(layout({title:"Email tidak valid",user,content:"<h1>Email tidak valid</h1><p><a href='/dashboard'>Kembali</a></p>"}),400);
          if(!(await rateLimit(env,`emailverify:${user.id}`,5,900)))return html(layout({title:"Terlalu banyak percobaan",user,content:"<h1>Terlalu banyak percobaan</h1><p>Tunggu 15 menit.</p>"}),429);
          const taken=await env.DB.prepare("SELECT id FROM users WHERE email_hash=? AND id<>?").bind(await sha256(email),user.id).first();
          if(taken)return html(layout({title:"Email sudah dipakai",user,content:"<h1>Email sudah terhubung ke akun lain</h1><p><a href='/dashboard'>Kembali</a></p>"}),400);
          await env.DB.prepare("UPDATE users SET pending_email_hash=?,pending_email_enc=? WHERE id=?")
            .bind(await sha256(email),await encryptEmail(env,email),user.id).run();
          const sent=await issueEmailCode(env,user.id,email,"verify");
          return html(layout({title:"Kode verifikasi email",user,content:`<h1>${sent?"Kode verifikasi dikirim":"Kode gagal dikirim"}</h1><p>${sent?"Periksa email kamu, lalu masukkan kode 8 digit di dashboard. Kode berlaku 10 menit dan hanya sekali pakai.":"Coba lagi nanti atau periksa konfigurasi Resend pemilik situs."}</p><p><a href="/dashboard">Ke dashboard</a></p>`}),sent?200:502);
        }
        if(path==="/email/verifikasi"){
          const row=await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(user.id).first();
          if(!row.pending_email_hash||!(await checkEmailCode(env,user.id,"verify",form.get("code"))))
            return html(layout({title:"Kode salah",user,content:"<h1>Kode verifikasi salah, kedaluwarsa, atau sudah dipakai</h1><p><a href='/dashboard'>Kembali ke dashboard</a></p>"}),400);
          const taken=await env.DB.prepare("SELECT id FROM users WHERE email_hash=? AND id<>?").bind(row.pending_email_hash,user.id).first();
          if(taken)return html(layout({title:"Email sudah dipakai",user,content:"<h1>Email sudah terhubung ke akun lain</h1>"}),400);
          await env.DB.prepare("UPDATE users SET email_hash=pending_email_hash,email_enc=pending_email_enc,email_verified_at=?,pending_email_hash=NULL,pending_email_enc=NULL WHERE id=?").bind(now(),user.id).run();
          return redirect("/dashboard");
        }
        if(path==="/email/hapus"){
          await env.DB.prepare("UPDATE users SET email_hash=NULL,email_enc=NULL,email_verified_at=NULL,pending_email_hash=NULL,pending_email_enc=NULL WHERE id=?").bind(user.id).run();
          await env.DB.prepare("DELETE FROM email_codes WHERE user_id=?").bind(user.id).run();
          return redirect("/dashboard");
        }
        if(path==="/keluar"){
          const cookie=req.headers.get("cookie")||"";const m=cookie.match(/zl_session=([^;]+)/);
          if(m)await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(decodeURIComponent(m[1]))).run();
          return redirect("/",{"set-cookie":"zl_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"});
        }
        if(path==="/tulis"||/^\/tulis\/\d+$/.test(path)){
          const title=String(form.get("title")||"").trim().slice(0,160);
          const body=String(form.get("body")||"").trim().slice(0,60000);
          const category=CATEGORIES.includes(form.get("category"))?form.get("category"):"Opini";
          const hubSlug=String(form.get("hub_slug")||"");
          const tags=String(form.get("tags")||"").split(",").map(t=>slugify(t.trim())).filter(Boolean).slice(0,8).join(",");
          const anonymous=form.get("anonymous")==="1"?1:0;
          const status=form.get("status")==="draft"?"draft":"published";
          const format=form.get("format")==="html"?"html":"markdown";
          if(title.length<4||body.length<40)return html(layout({title:"Artikel belum lengkap",user,content:"<h1>Artikel belum lengkap</h1><p>Judul minimal 4 karakter dan isi minimal 40 karakter.</p><p><a href='/tulis'>Kembali menulis</a></p>"}),400);
          if(status==="published"){
            const ruleError=validateArticle(body,format);
            if(ruleError)return html(layout({title:"Artikel melanggar aturan",user,content:`<h1>Artikel belum bisa diterbitkan</h1><div class="error">${esc(ruleError)}</div><p>Perbaiki isi artikel, atau simpan sebagai draf untuk diperbaiki. Baca <a href="/artikel/aturan-artikel-azaelve">aturan artikel Azaelve</a>.</p><p><a href="/tulis">Kembali ke editor</a></p>`}),400);
          }
          const idm=path.match(/^\/tulis\/(\d+)$/);
          if(idm){
            const a=await env.DB.prepare("SELECT * FROM articles WHERE id=? AND author_id=?").bind(+idm[1],user.id).first();
            if(!a)return html(layout({title:"Tidak ditemukan",user,content:"<h1>Artikel tidak ditemukan</h1>"}),404);
            await env.DB.prepare("UPDATE articles SET title=?,body=?,category=?,tags=?,hub_slug=?,anonymous=?,status=?,format=?,updated_at=? WHERE id=?")
              .bind(title,body,category,tags,hubSlug,anonymous,status,format,now(),a.id).run();
            return redirect(`/artikel/${a.slug}`);
          }
          if(!(await rateLimit(env,`post:${user.id}`,30,3600)))return html(layout({title:"Terlalu cepat",user,content:"<h1>Terlalu banyak artikel</h1><p>Batas 30 artikel per jam. Coba lagi nanti.</p>"}),429);
          let slug=slugify(title),base=slug,i=2;
          while(await env.DB.prepare("SELECT id FROM articles WHERE slug=?").bind(slug).first())slug=`${base}-${i++}`;
          await env.DB.prepare("INSERT INTO articles(slug,title,body,category,tags,hub_slug,author_id,anonymous,status,format,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
            .bind(slug,title,body,category,tags,hubSlug,user.id,anonymous,status,format,now(),now()).run();
          return redirect(`/artikel/${slug}`);
        }
        let m;
        if(m=path.match(/^\/artikel\/(\d+)\/hapus$/)){await env.DB.prepare("DELETE FROM articles WHERE id=? AND author_id=?").bind(+m[1],user.id).run();return redirect("/dashboard");}
        if(m=path.match(/^\/bookmark\/(\d+)$/)){
          const ex=await env.DB.prepare("SELECT 1 x FROM bookmarks WHERE user_id=? AND article_id=?").bind(user.id,+m[1]).first();
          if(ex)await env.DB.prepare("DELETE FROM bookmarks WHERE user_id=? AND article_id=?").bind(user.id,+m[1]).run();
          else await env.DB.prepare("INSERT OR IGNORE INTO bookmarks(user_id,article_id) VALUES(?,?)").bind(user.id,+m[1]).run();
          return redirect(req.headers.get("referer")||"/bookmark");
        }
        if(m=path.match(/^\/ikuti\/(\d+)$/)){
          if(+m[1]!==user.id){
            const ex=await env.DB.prepare("SELECT 1 x FROM follows WHERE user_id=? AND author_id=?").bind(user.id,+m[1]).first();
            if(ex)await env.DB.prepare("DELETE FROM follows WHERE user_id=? AND author_id=?").bind(user.id,+m[1]).run();
            else await env.DB.prepare("INSERT OR IGNORE INTO follows(user_id,author_id) VALUES(?,?)").bind(user.id,+m[1]).run();
          }
          return redirect(req.headers.get("referer")||"/mengikuti");
        }
        if(m=path.match(/^\/lapor\/(\d+)$/)){
          const reason=String(form.get("reason")||"").trim().slice(0,300);
          if(reason)await env.DB.prepare("INSERT INTO reports(article_id,reporter_id,reason,created_at) VALUES(?,?,?,?)").bind(+m[1],user.id,reason,now()).run();
          return html(layout({title:"Laporan terkirim",user,content:"<h1>Laporan terkirim</h1><p>Terima kasih. Moderator akan meninjau artikel ini.</p><p><a href='/'>Halaman utama</a></p>"}));
        }
        if(m=path.match(/^\/moderasi\/(\d+)$/)){
          if(user.role!=="admin")return html(layout({title:"Ditolak",user,content:"<h1>Khusus admin</h1>"}),403);
          const r=await env.DB.prepare("SELECT * FROM reports WHERE id=?").bind(+m[1]).first();
          if(r){
            if(form.get("action")==="hide")await env.DB.prepare("UPDATE articles SET status='hidden' WHERE id=?").bind(r.article_id).run();
            await env.DB.prepare("UPDATE reports SET status='closed' WHERE id=?").bind(r.id).run();
          }
          return redirect("/dashboard");
        }
        if(path==="/chat"){
          const body=String(form.get("body")||"").trim().slice(0,500);
          if(!body)return redirect("/chat");
          if(!(await rateLimit(env,`chat:${user.id}`,20,60)))return html(layout({title:"Terlalu cepat",user,content:"<h1>Terlalu cepat</h1><p>Batas 20 pesan per menit.</p><p><a href='/chat'>Kembali ke chat</a></p>"}),429);
          await env.DB.prepare("INSERT INTO chat_messages(user_id,body,created_at) VALUES(?,?,?)").bind(user.id,body,now()).run();
          return redirect("/chat");
        }
        if(m=path.match(/^\/chat\/(\d+)\/hapus$/)){
          if(user.role!=="admin")return html(layout({title:"Ditolak",user,content:"<h1>Khusus admin</h1>"}),403);
          await env.DB.prepare("DELETE FROM chat_messages WHERE id=?").bind(+m[1]).run();
          return redirect("/chat");
        }
        if(path==="/impor"){
          const file=form.get("file");
          if(!file||typeof file==="string")return html(layout({title:"Impor gagal",user,content:"<h1>Impor gagal</h1><p>File tidak ditemukan.</p>"}),400);
          if(file.size>200*1024)return html(layout({title:"Impor gagal",user,content:"<h1>File terlalu besar</h1><p>Maksimum 200 KB.</p>"}),413);
          const name=String(file.name||"artikel").slice(0,120);
          const ext=(name.split(".").pop()||"").toLowerCase();
          if(!["md","markdown","txt","html","htm","css","js"].includes(ext))
            return html(layout({title:"Impor gagal",user,content:"<h1>Jenis file tidak didukung</h1><p>Gunakan .md, .txt, .html, .css, atau .js.</p>"}),400);
          let text=await file.text();
          if(text.includes("\0"))return html(layout({title:"Impor gagal",user,content:"<h1>File bukan teks</h1>"}),400);
          let format="markdown",body=text.slice(0,60000);
          if(ext==="html"||ext==="htm")format="html";
          if(ext==="css") {format="html";body=`<style>\n${body}\n</style><p>Pratinjau CSS dari file ${esc(name)}</p>`;}
          if(ext==="js") {format="html";body=`<div id="app"></div><script>\n${body.replace(/<\/script/gi,"<\\/script")}\n<\/script>`;}
          const title=name.replace(/\.[^.]+$/,"").replace(/[-_]+/g," ").trim().slice(0,160)||"Artikel impor";
          let slug=slugify(title),base=slug,i=2;
          while(await env.DB.prepare("SELECT id FROM articles WHERE slug=?").bind(slug).first())slug=`${base}-${i++}`;
          const res=await env.DB.prepare("INSERT INTO articles(slug,title,body,category,tags,hub_slug,author_id,anonymous,status,format,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
            .bind(slug,title,body,"Panduan","impor","",user.id,0,"draft",format,now(),now()).run();
          return redirect(`/tulis/${res.meta.last_row_id}`);
        }
        if(path==="/hubs"){
          const name=String(form.get("name")||"").trim().slice(0,60),desc=String(form.get("description")||"").trim().slice(0,240);
          if(name.length>=3)await env.DB.prepare("INSERT OR IGNORE INTO hubs(slug,name,description,owner_id,created_at) VALUES(?,?,?,?,?)").bind(slugify(name),name,desc,user.id,now()).run();
          return redirect(`/hub/${slugify(name)}`);
        }
        if(path==="/kode-pemulihan"){
          const recovery=randToken(18);
          await env.DB.prepare("UPDATE users SET recovery_hash=? WHERE id=?").bind(await sha256(recovery),user.id).run();
          const content=`<h1>Kode pemulihan baru</h1><div class="subtitle">Ditampilkan sekali, kode lama tidak berlaku lagi</div>
<div class="warn notice"><strong>Kode pemulihan:</strong><br><code style="font-size:18px">${esc(recovery)}</code></div>
<p><a href="/dashboard">Kembali ke dashboard</a></p>`;
          return html(layout({title:"Kode pemulihan baru",user,content}));
        }
        if(path==="/profil"){
          let website=String(form.get("website")||"").trim().slice(0,200);
          if(website&&!/^https:\/\/[^\s]+$/.test(website))website="";
          await env.DB.prepare("UPDATE users SET bio=?,display_name=?,location=?,website=? WHERE id=?")
            .bind(String(form.get("bio")||"").slice(0,500),String(form.get("display_name")||"").slice(0,60),String(form.get("location")||"").slice(0,80),website,user.id).run();
          return redirect("/dashboard");
        }
        if(path==="/hapus-akun"){
          if(String(form.get("confirm")||"")!==user.username)return html(layout({title:"Konfirmasi salah",user,content:"<h1>Konfirmasi salah</h1><p>Akun tidak dihapus.</p>"}),400);
          await env.DB.prepare("DELETE FROM bookmarks WHERE user_id=?").bind(user.id).run();
          await env.DB.prepare("DELETE FROM follows WHERE user_id=? OR author_id=?").bind(user.id,user.id).run();
          await env.DB.prepare("DELETE FROM articles WHERE author_id=?").bind(user.id).run();
          await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(user.id).run();
          await env.DB.prepare("DELETE FROM oauth_accounts WHERE user_id=?").bind(user.id).run();
          await env.DB.prepare("DELETE FROM email_codes WHERE user_id=?").bind(user.id).run();
          await env.DB.prepare("DELETE FROM users WHERE id=?").bind(user.id).run();
          return redirect("/",{"set-cookie":"zl_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"});
        }
      }
      return html(layout({title:"Tidak ditemukan",user,content:"<h1>Halaman tidak ditemukan</h1><p><a href='/'>Halaman utama</a></p>"}),404);
    }catch(e){
      return html(layout({title:"Kesalahan",user,content:`<h1>Terjadi kesalahan</h1><p>${esc(e.message||e)}</p>`}),500);
    }
  }
};
