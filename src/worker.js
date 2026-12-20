// Zlapors — platform artikel publik pseudonim, privasi-first.
// Cloudflare Worker + D1. Tanpa email wajib, tanpa analytics, tanpa menyimpan IP pembaca/penulis.
const CATEGORIES = ["Teknologi","Anime & Manga","Game","Cerita","Panduan","Opini","Sains","Sejarah","Musik","Film"];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slugify = s => String(s||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90) || "artikel";
const now = () => Math.floor(Date.now()/1000);
const fmtDate = ts => new Date(ts*1000).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"});
const excerpt = (s,n=220) => { s=String(s||"").replace(/[#>*_`\[\]()!-]/g," ").replace(/\s+/g," ").trim(); return s.length>n ? s.slice(0,n).trim()+"…" : s; };
function b64u(buf){let s="";const b=new Uint8Array(buf);for(let i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
async function sha256(s){return b64u(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));}
async function hashPass(pass,salt){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:120000,hash:"SHA-256"},key,256);
  return b64u(bits);
}
const randToken=(n=32)=>b64u(crypto.getRandomValues(new Uint8Array(n)));
function timingEq(a,b){a=String(a);b=String(b);if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0;}
function md(src){
  const lines=String(src||"").split(/\r?\n/);let out="",inList=false,inCode=false,code="";
  const inline=s=>esc(s)
    .replace(/`([^`]+)`/g,"<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" rel="nofollow noopener noreferrer" target="_blank">$1</a>');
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
  // CSP di dalam frame melarang jaringan keluar kecuali gambar https/data.
  const doc=`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data:; font-src https: data:; media-src https: data:; connect-src 'none'; form-action 'none'; base-uri 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:sans-serif;margin:16px;color:#202122}</style></head><body>${code}</body></html>`;
  return `<iframe title="${esc(title)}" sandbox="allow-scripts" referrerpolicy="no-referrer" loading="lazy" style="width:100%;height:520px;border:1px solid #a2a9b1;background:#fff" srcdoc="${esc(doc)}"></iframe>
  <p class="meta">Konten interaktif di atas berjalan dalam sandbox terisolasi: tidak dapat mengakses akun, cookie, atau sesi pembaca, dan tidak dapat mengirim data ke jaringan.</p>`;
}
let ready=null;
async function ensureDB(env){
  if(ready)return ready;
  ready=(async()=>{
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
`CREATE INDEX IF NOT EXISTS idx_chat_created ON chat_messages(created_at DESC)`];
    for(const s of stmts) await env.DB.prepare(s).run();
    const cols=(await env.DB.prepare("PRAGMA table_info(users)").all()).results.map(c=>c.name);
    for(const [col,def] of [["display_name","TEXT DEFAULT ''"],["website","TEXT DEFAULT ''"],["location","TEXT DEFAULT ''"]])
      if(!cols.includes(col)) await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${col} ${def}`).run();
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
    const a=await env.DB.prepare("SELECT COUNT(*) n FROM articles").first();
    if(!a.n){
      // Penulis sistem internal, tidak bisa login (hash acak tidak diketahui).
      await env.DB.prepare("INSERT OR IGNORE INTO users(id,username,pass_hash,salt,bio,role,created_at) VALUES(1,'zlapors',?,?,'Akun sistem Zlapors.','system',?)")
        .bind(randToken(24),randToken(16),now()).run();
      const seeds=[
["Selamat datang di Zlapors","Panduan","zlapors,panduan,privasi","panduan",
`## Apa itu Zlapors

Zlapors adalah tempat menulis artikel publik dengan nama samaran. Pembaca bisa mencari artikel berdasarkan kata kunci, kategori, tag, hub, atau penulis, tanpa harus membuat akun.

## Cara mulai menulis

- Buat akun dengan **username samaran**. Email tidak diminta.
- Simpan kode pemulihan yang ditampilkan sekali saat mendaftar.
- Tulis artikel dari dashboard, pilih kategori dan tag agar mudah ditemukan.
- Aktifkan mode anonim per artikel bila nama samaranmu tidak ingin ditampilkan.

## Prinsip

Tampilan dibuat sederhana seperti ensiklopedia: putih bersih, fokus pada teks, sidebar, infobox, dan daftar isi. Tidak ada iklan dan tidak ada pelacak analitik.`],
["Privasi penulis di Zlapors: yang dilindungi dan batasnya","Teknologi","privasi,pseudonim,keamanan","teknologi",
`## Yang tidak diminta

Zlapors tidak meminta nama asli, email, nomor telepon, atau foto profil. Identitas publikmu adalah username samaran yang kamu pilih.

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
        await env.DB.prepare("INSERT OR IGNORE INTO articles(slug,title,body,category,tags,hub_slug,author_id,status,created_at,updated_at) VALUES(?,?,?,?,?,?,1,'published',?,?)")
          .bind(slugify(s[0]),s[0],s[4],s[1],s[2],s[3],now(),now()).run();
      }
    }
  })();
  return ready;
}
async function currentUser(req,env){
  const cookie=req.headers.get("cookie")||"";
  const m=cookie.match(/(?:^|;\s*)zl_session=([^;]+)/); if(!m)return null;
  const th=await sha256(decodeURIComponent(m[1]));
  const row=await env.DB.prepare("SELECT u.*,s.csrf FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(th,now()).first();
  if(!row||row.banned)return null;
  return row;
}
function layout({title,user,content,sidebarExtra="",desc="Zlapors — artikel publik pseudonim yang mengutamakan privasi penulis dan mudah dicari pembaca."}){
  const auth=user?`<a href="/dashboard">${esc(user.username)}</a> · <a href="/tulis">Tulis artikel</a> · <form class="inline" method="post" action="/keluar"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="linkbtn">Keluar</button></form>`
    :`<a href="/masuk">Masuk</a> · <a href="/daftar">Buat akun</a>`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — Zlapors</title><meta name="description" content="${esc(desc)}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='white'/%3E%3Ctext x='50' y='72' font-size='72' text-anchor='middle' font-family='Georgia'%3EZ%3C/text%3E%3C/svg%3E">
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f6f6;color:#202122;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65}
a{color:#3366cc;text-decoration:none}a:hover{text-decoration:underline}a:visited{color:#795cb2}
.topbar{background:#fff;border-bottom:1px solid #a7d7f9;padding:8px 16px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
.logo{font-family:Georgia,'Times New Roman',serif;font-size:28px;color:#000}.logo:hover{text-decoration:none}.tagline{font-size:12px;color:#54595d}
.searchbox{flex:1;min-width:220px;display:flex}.searchbox input{flex:1;padding:7px 10px;border:1px solid #a2a9b1;border-right:0;font-size:15px}.searchbox button{padding:7px 14px;border:1px solid #a2a9b1;background:#f8f9fa;cursor:pointer}
.personal{font-size:13px;white-space:nowrap}.inline{display:inline}.linkbtn{background:none;border:0;color:#3366cc;cursor:pointer;font:inherit;padding:0}.linkbtn:hover{text-decoration:underline}
.wrap{display:flex;max-width:1400px;margin:0 auto;align-items:flex-start}
.sidebar{width:176px;flex:none;padding:18px 14px;font-size:13px}.sidebar h3{font-size:12px;color:#54595d;border-bottom:1px solid #c8ccd1;padding-bottom:3px;margin:16px 0 6px;font-weight:normal}
.sidebar ul{list-style:none;margin:0;padding:0}.sidebar li{margin:3px 0}
.main{flex:1;min-width:0;background:#fff;border:1px solid #a7d7f9;border-top:0;padding:22px 30px 40px;min-height:80vh}
h1{font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:30px;border-bottom:1px solid #a2a9b1;padding-bottom:6px;margin:0 0 6px;line-height:1.25}
h2{font-family:Georgia,serif;font-weight:normal;font-size:22px;border-bottom:1px solid #a2a9b1;padding-bottom:3px;margin:28px 0 10px}
h3{font-size:17px;margin:22px 0 8px}h4{font-size:15px;margin:18px 0 6px}
.subtitle{font-size:13px;color:#54595d;margin-bottom:14px}.editlink{font-family:sans-serif;font-size:12px;margin-left:10px}
.infobox{float:right;width:280px;border:1px solid #a2a9b1;background:#f8f9fa;margin:0 0 16px 20px;font-size:13px}
.infobox th{background:#eaecf0;text-align:center;padding:6px;font-family:Georgia,serif;font-size:16px}
.infobox td{padding:4px 8px;vertical-align:top}.infobox td:first-child{font-weight:bold;width:42%}
.toc{display:inline-block;border:1px solid #a2a9b1;background:#f8f9fa;padding:10px 18px 10px 14px;margin:10px 0 16px;font-size:14px}
.toc-title{text-align:center;font-weight:bold}.toc ol{margin:6px 0;padding-left:22px}.toc-l3{margin-left:16px}.toc-l4{margin-left:32px}
.article-list{list-style:none;padding:0}.article-list li{border-bottom:1px solid #eaecf0;padding:12px 0}
.article-list .t{font-size:18px}.meta{font-size:13px;color:#54595d}
.catlinks{border:1px solid #a2a9b1;background:#f8f9fa;padding:7px 12px;margin-top:30px;font-size:13px;clear:both}
.notice{border:1px solid #a7d7f9;background:#eaf3ff;padding:10px 14px;margin:14px 0}.warn{border-color:#fc3;background:#fef6e7}
.error{border:1px solid #d33;background:#fee7e6;padding:10px 14px;margin:14px 0}
form .field{margin:12px 0}label{display:block;font-weight:bold;margin-bottom:3px}input[type=text],input[type=password],textarea,select{width:100%;max-width:640px;padding:8px;border:1px solid #a2a9b1;font:inherit;background:#fff}
textarea{max-width:100%}button.btn{background:#3366cc;color:#fff;border:1px solid #2a4b8d;padding:8px 18px;cursor:pointer;font:inherit}button.btn:hover{background:#447ff5}
button.plain{background:#f8f9fa;border:1px solid #a2a9b1;padding:6px 14px;cursor:pointer;font:inherit}
table.wikitable{border-collapse:collapse;margin:12px 0}table.wikitable th,table.wikitable td{border:1px solid #a2a9b1;padding:6px 10px;text-align:left}table.wikitable th{background:#eaecf0}
.columns{columns:2;column-gap:40px}@media(max-width:760px){.sidebar{display:none}.main{padding:16px}.infobox{float:none;width:100%;margin:0 0 14px}.columns{columns:1}}
.footer{max-width:1400px;margin:0 auto;padding:16px 30px;font-size:12px;color:#54595d}
code{background:#f8f9fa;border:1px solid #eaecf0;padding:0 4px}pre{background:#f8f9fa;border:1px solid #eaecf0;padding:12px;overflow:auto}
blockquote{border-left:3px solid #c8ccd1;margin-left:0;padding-left:16px;color:#363636}
.rank{font-size:14px}.rank li{margin:6px 0}
</style></head><body>
<header class="topbar"><div><a class="logo" href="/">Zlapors</a><div class="tagline">Artikel publik, penulis pseudonim</div></div>
<form class="searchbox" action="/cari" method="get" role="search"><input name="q" placeholder="Cari artikel, tag, hub, penulis…" aria-label="Cari"><button>Cari</button></form>
<nav class="personal">${auth}</nav></header>
<div class="wrap">
<nav class="sidebar">
<h3>Navigasi</h3><ul><li><a href="/">Halaman Utama</a></li><li><a href="/terbaru">Artikel terbaru</a></li><li><a href="/populer">Artikel populer</a></li><li><a href="/acak">Artikel acak</a></li><li><a href="/hubs">Hubs</a></li><li><a href="/chat">Chat publik</a></li></ul>
<h3>Kategori</h3><ul>${CATEGORIES.map(c=>`<li><a href="/kategori/${slugify(c)}">${esc(c)}</a></li>`).join("")}</ul>
<h3>Penulis</h3><ul><li><a href="/daftar">Buat akun samaran</a></li><li><a href="/dashboard">Dashboard</a></li><li><a href="/bookmark">Bookmark saya</a></li><li><a href="/mengikuti">Penulis diikuti</a></li></ul>
<h3>Tentang</h3><ul><li><a href="/privasi">Privasi</a></li><li><a href="/artikel/selamat-datang-di-zlapors">Tentang Zlapors</a></li></ul>
${sidebarExtra}</nav>
<main class="main">${content}</main></div>
<footer class="footer">Zlapors di azaelve.cv — tanpa email wajib, tanpa iklan, tanpa pelacak analitik. Isi artikel adalah tanggung jawab penulisnya. <a href="/privasi">Kebijakan privasi</a></footer>
</body></html>`;
}
function html(body,status=200,headers={}){return new Response(body,{status,headers:{"content-type":"text/html; charset=utf-8","x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-frame-options":"DENY","content-security-policy":"default-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'none'; base-uri 'self'; form-action 'self'",...headers}});}
function redirect(to,headers={}){return new Response(null,{status:303,headers:{location:to,...headers}});}
const articleSelect=`SELECT a.*,u.username AS author_name FROM articles a JOIN users u ON u.id=a.author_id`;
function articleList(rows){
  if(!rows.length)return `<p><em>Belum ada artikel di sini.</em></p>`;
  return `<ul class="article-list">${rows.map(a=>`<li><a class="t" href="/artikel/${esc(a.slug)}">${esc(a.title)}</a>
<div class="meta">${a.anonymous?"oleh <em>Anonim</em>":`oleh <a href="/penulis/${esc(a.author_name)}">${esc(a.author_name)}</a>`} · ${fmtDate(a.created_at)} · <a href="/kategori/${slugify(a.category)}">${esc(a.category)}</a> · ${a.views} kali dibaca</div>
<div>${esc(excerpt(a.body))}</div></li>`).join("")}</ul>`;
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
  const content=`<h1>Zlapors</h1><div class="subtitle">Ensiklopedia artikel publik dari penulis pseudonim</div>
<p><strong>Zlapors</strong> adalah website artikel publik yang mengutamakan privasi penulis. Penulis memakai nama samaran, email tidak diminta, dan pembaca dapat mencari artikel berdasarkan kata kunci, kategori, tag, hub, atau penulis tanpa membuat akun.</p>
<div class="notice">Saat ini ada <strong>${stats.articles}</strong> artikel dari <strong>${stats.authors}</strong> penulis samaran dalam <strong>${stats.hubs}</strong> hub. <a href="/daftar">Buat akun samaran</a> untuk mulai menulis, atau <a href="/artikel/privasi-penulis-di-zlapors-yang-dilindungi-dan-batasnya">baca cara privasi bekerja</a>.</div>
<h2>Artikel terbaru</h2>${articleList(latest)}
<h2>Hubs</h2><div class="columns"><ul>${hubs.map(h=>`<li><a href="/hub/${esc(h.slug)}">${esc(h.name)}</a> (${h.n} artikel) — ${esc(h.description)}</li>`).join("")}</ul></div>`;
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
  const actions=user?`<p>
<form class="inline" method="post" action="/bookmark/${a.id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="plain">${bookmarked?"Hapus bookmark":"Bookmark"}</button></form>
${!a.anonymous&&user.id!==a.author_id?`<form class="inline" method="post" action="/ikuti/${a.author_id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="plain">Ikuti / berhenti mengikuti penulis</button></form>`:""}
${user.id===a.author_id?`<a href="/tulis/${a.id}">Sunting artikel</a>`:""}</p>
<details><summary>Laporkan artikel ini</summary><form method="post" action="/lapor/${a.id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Alasan laporan</label><input type="text" name="reason" maxlength="300" required></div><button class="plain">Kirim laporan</button></form></details>`
  :`<p class="meta"><a href="/masuk">Masuk</a> untuk bookmark, mengikuti penulis, atau melaporkan artikel.</p>`;
  const content=`<h1>${esc(a.title)}</h1><div class="subtitle">Dari Zlapors, artikel publik pseudonim</div>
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
<table class="wikitable"><tr><th>Hub</th><th>Artikel</th><th>Keterangan</th></tr>
${hubs.map(h=>`<tr><td><a href="/hub/${esc(h.slug)}">${esc(h.name)}</a></td><td>${h.n}</td><td>${esc(h.description)}</td></tr>`).join("")}</table>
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
  const rows=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' AND a.author_id=? AND a.anonymous=0 ORDER BY a.created_at DESC LIMIT 50`).bind(author.id).all()).results;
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
function authPage(user,mode,error=""){
  const isReg=mode==="daftar";
  const content=`<h1>${isReg?"Buat akun samaran":"Masuk"}</h1><div class="subtitle">${isReg?"Tanpa email, tanpa nama asli":"Gunakan username samaranmu"}</div>
${error?`<div class="error">${esc(error)}</div>`:""}
${isReg?`<div class="notice">Pilih username yang tidak terhubung dengan identitas aslimu. Kode pemulihan akan ditampilkan <strong>sekali</strong> setelah pendaftaran; simpan baik-baik karena email pemulihan tidak ada.</div>`:""}
<form method="post" action="/${mode}">
<div class="field"><label>Username samaran</label><input type="text" name="username" pattern="[A-Za-z0-9_]{3,30}" required autocomplete="username"></div>
<div class="field"><label>Kata sandi</label><input type="password" name="password" minlength="10" required autocomplete="${isReg?"new-password":"current-password"}"></div>
${isReg?`<div class="field"><label>Kode klaim admin (khusus pemilik situs, boleh kosong)</label><input type="password" name="admin_claim" autocomplete="off"></div>`:""}
<button class="btn">${isReg?"Buat akun":"Masuk"}</button></form>
<p>${isReg?`Sudah punya akun? <a href="/masuk">Masuk</a>`:`Belum punya akun? <a href="/daftar">Buat akun samaran</a>`}</p>`;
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
<p><a href="/tulis"><strong>Tulis artikel baru</strong></a> · <a href="/bookmark">Bookmark</a> · <a href="/mengikuti">Penulis diikuti</a> · <a href="/penulis/${esc(user.username)}">Profil publik</a> · <a href="/ekspor">Ekspor data saya (JSON)</a></p>
<h2>Artikel saya</h2>
${mine.length?`<table class="wikitable"><tr><th>Judul</th><th>Status</th><th>Anonim</th><th>Dibaca</th><th>Aksi</th></tr>
${mine.map(a=>`<tr><td><a href="/artikel/${esc(a.slug)}">${esc(a.title)}</a></td><td>${esc(a.status)}</td><td>${a.anonymous?"Ya":"Tidak"}</td><td>${a.views}</td>
<td><a href="/tulis/${a.id}">Sunting</a> · <form class="inline" method="post" action="/artikel/${a.id}/hapus" onsubmit="return confirm('Hapus artikel ini permanen?')"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="linkbtn">Hapus</button></form></td></tr>`).join("")}</table>`:"<p>Belum ada artikel. <a href='/tulis'>Tulis yang pertama</a>.</p>"}
<h2>Profil</h2><form method="post" action="/profil"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Nama tampil (samaran)</label><input type="text" name="display_name" maxlength="60" value="${esc(user.display_name||"")}"></div>
<div class="field"><label>Lokasi (opsional, umum saja)</label><input type="text" name="location" maxlength="80" value="${esc(user.location||"")}"></div>
<div class="field"><label>Situs web (https://…)</label><input type="text" name="website" maxlength="200" value="${esc(user.website||"")}"></div>
<div class="field"><label>Bio publik (jangan tulis identitas asli)</label><textarea name="bio" rows="3" maxlength="500">${esc(user.bio||"")}</textarea></div>
<button class="btn">Simpan bio</button></form>
${user.role==="admin"?`<h2>Moderasi — laporan terbuka (${reports.length})</h2>
${reports.length?`<table class="wikitable"><tr><th>Artikel</th><th>Alasan</th><th>Aksi</th></tr>${reports.map(r=>`<tr><td><a href="/artikel/${esc(r.slug)}">${esc(r.title)}</a></td><td>${esc(r.reason)}</td>
<td><form class="inline" method="post" action="/moderasi/${r.id}"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<button class="plain" name="action" value="hide">Sembunyikan artikel</button> <button class="plain" name="action" value="dismiss">Abaikan laporan</button></form></td></tr>`).join("")}</table>`:"<p>Tidak ada laporan terbuka.</p>"}`:""}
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
<div class="meta">Mode HTML menjalankan kode hanya di iframe sandbox tanpa akses sesi/cookie/jaringan.</div></div>
<div class="field"><label>Isi artikel</label><textarea name="body" rows="24" maxlength="60000" required placeholder="Tulis ringkasan pembuka…&#10;&#10;## Bagian pertama&#10;Isi…">${esc(a?.body||"")}</textarea></div>
<div class="field"><label><input type="checkbox" name="anonymous" value="1" ${a?.anonymous?"checked":""}> Terbitkan sebagai Anonim (username tidak ditampilkan)</label></div>
<div class="field"><label>Status</label><select name="status"><option value="published" ${a?.status==="published"?"selected":""}>Publik</option><option value="draft" ${a?.status==="draft"?"selected":""}>Draf</option></select></div>
<button class="btn">${a?"Simpan perubahan":"Terbitkan"}</button></form>`;
  return html(layout({title:a?"Sunting artikel":"Tulis artikel",user,content}));
}


async function chatPage(env,user){
  const msgs=(await env.DB.prepare("SELECT c.*,u.username FROM chat_messages c JOIN users u ON u.id=c.user_id ORDER BY c.id DESC LIMIT 100").all()).results.reverse();
  const content=`<h1>Chat publik</h1><div class="subtitle">Ruang obrolan pseudonim — jangan bagikan data pribadi</div>
<meta http-equiv="refresh" content="30">
<table class="wikitable" style="width:100%"><tr><th style="width:180px">Waktu</th><th style="width:160px">Penulis</th><th>Pesan</th>${user&&user.role==="admin"?"<th>Aksi</th>":""}</tr>
${msgs.map(m=>`<tr><td class="meta">${new Date(m.created_at*1000).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})}</td>
<td><a href="/penulis/${esc(m.username)}">${esc(m.username)}</a></td><td>${esc(m.body)}</td>
${user&&user.role==="admin"?`<td><form method="post" action="/chat/${m.id}/hapus"><input type="hidden" name="csrf" value="${esc(user.csrf)}"><button class="linkbtn">Hapus</button></form></td>`:""}</tr>`).join("")||'<tr><td colspan="3"><em>Belum ada pesan.</em></td></tr>'}
</table>
${user?`<form method="post" action="/chat"><input type="hidden" name="csrf" value="${esc(user.csrf)}">
<div class="field"><label>Pesan sebagai ${esc(user.username)}</label><input type="text" name="body" maxlength="500" required placeholder="Tulis pesan…"></div>
<button class="btn">Kirim</button></form>`:`<p><a href="/masuk">Masuk</a> untuk ikut chat. Membaca chat tidak perlu akun.</p>`}`;
  return html(layout({title:"Chat publik",user,content}));
}
export default {
  async fetch(req,env){
    await ensureDB(env);
    const url=new URL(req.url),path=url.pathname;
    const user=await currentUser(req,env);
    try{
      if(req.method==="GET"){
        if(path==="/")return homePage(env,user);
        if(path==="/cari")return searchPage(env,user,url.searchParams.get("q")||"");
        if(path==="/terbaru"){const r=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' ORDER BY a.created_at DESC LIMIT 50`).all()).results;return listPage(env,user,"Artikel terbaru","50 artikel publik terakhir",r);}
        if(path==="/populer"){const r=(await env.DB.prepare(`${articleSelect} WHERE a.status='published' ORDER BY a.views DESC LIMIT 50`).all()).results;return listPage(env,user,"Artikel populer","Paling banyak dibaca",r);}
        if(path==="/acak"){const a=await env.DB.prepare("SELECT slug FROM articles WHERE status='published' ORDER BY RANDOM() LIMIT 1").first();return redirect(a?`/artikel/${a.slug}`:"/");}
        if(path.startsWith("/artikel/"))return articlePage(env,user,decodeURIComponent(path.slice(9)));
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
        if(path==="/masuk")return user?redirect("/dashboard"):authPage(user,"masuk");
        if(path==="/daftar")return user?redirect("/dashboard"):authPage(user,"daftar");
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
        if(path==="/privasi")return html(layout({title:"Privasi",user,content:`<h1>Kebijakan privasi Zlapors</h1><div class="subtitle">Ditulis apa adanya, termasuk batasnya</div>
<h2>Data yang dikumpulkan</h2><ul><li>Username samaran, hash kata sandi (PBKDF2), hash kode pemulihan, bio yang kamu tulis.</li>
<li>Artikel, draf, bookmark, follow, dan laporan yang kamu buat.</li><li>Sesi login (hash token) agar kamu tetap masuk.</li></ul>
<h2>Data yang tidak dikumpulkan aplikasi</h2><ul><li>Nama asli, email, nomor telepon — tidak diminta.</li>
<li>Alamat IP pembaca/penulis — tidak disimpan aplikasi.</li><li>Analitik, iklan, dan pelacak pihak ketiga — tidak dipasang.</li></ul>
<h2>Batas kejujuran</h2><p>Hosting dan jaringan (Cloudflare) memproses metadata koneksi untuk mengantarkan halaman dan keamanan; itu di luar kendali aplikasi. Artikel anonim tidak menampilkan username ke publik, tetapi tetap terhubung ke akun di basis data untuk penyuntingan dan moderasi. Isi tulisan dapat mengungkap identitas bila penulis memasukkan detail pribadi.</p>
<h2>Hak penulis</h2><p>Kamu dapat mengekspor datamu dari dashboard, menghapus artikel, dan menghapus akun beserta datanya secara permanen.</p>`}));
        if(path==="/ekspor"){if(!user)return redirect("/masuk");
          const articles=(await env.DB.prepare("SELECT slug,title,body,category,tags,hub_slug,anonymous,status,created_at,updated_at FROM articles WHERE author_id=?").bind(user.id).all()).results;
          return new Response(JSON.stringify({username:user.username,bio:user.bio,articles},null,2),{headers:{"content-type":"application/json","content-disposition":"attachment; filename=zlapors-ekspor.json"}});}
        if(path==="/api/cari"){const q=(url.searchParams.get("q")||"").slice(0,120);const like=`%${q}%`;
          const r=q?(await env.DB.prepare("SELECT slug,title,category,tags,views,created_at FROM articles WHERE status='published' AND (title LIKE ? OR body LIKE ? OR tags LIKE ?) ORDER BY views DESC LIMIT 50").bind(like,like,like).all()).results:[];
          return Response.json({q,results:r});}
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
          if(!/^[A-Za-z0-9_]{3,30}$/.test(username))return authPage(user,"daftar","Username harus 3–30 karakter huruf, angka, atau garis bawah.");
          if(password.length<10)return authPage(user,"daftar","Kata sandi minimal 10 karakter.");
          if(!(await rateLimit(env,`reg:${username.toLowerCase()}`,5,3600)))return authPage(user,"daftar","Terlalu banyak percobaan. Coba lagi nanti.");
          const exists=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(username).first();
          if(exists)return authPage(user,"daftar","Username sudah dipakai. Pilih nama samaran lain.");
          const salt=randToken(16),recovery=randToken(18);
          let role="author";
          const claim=String(form.get("admin_claim")||"");
          if(claim&&env.ADMIN_CLAIM_HASH&&timingEq(await sha256(claim),env.ADMIN_CLAIM_HASH))role="admin";
          const res=await env.DB.prepare("INSERT INTO users(username,pass_hash,salt,recovery_hash,role,created_at) VALUES(?,?,?,?,?,?)")
            .bind(username,await hashPass(password,salt),salt,await sha256(recovery),role,now()).run();
          const cookie=await makeSession(env,res.meta.last_row_id);
          const content=`<h1>Akun ${esc(username)} dibuat</h1><div class="subtitle">Simpan kode pemulihan ini sekarang</div>
<div class="warn notice"><strong>Kode pemulihan (ditampilkan sekali):</strong><br><code style="font-size:18px">${esc(recovery)}</code><br>
Tanpa email, kode ini satu-satunya jalan pemulihan akun. Jangan bagikan ke siapa pun.</div>
<p><a href="/tulis">Tulis artikel pertama</a> · <a href="/dashboard">Ke dashboard</a></p>`;
          return html(layout({title:"Akun dibuat",user:{username,csrf:""},content}),200,{"set-cookie":cookie});
        }
        if(path==="/masuk"){
          const username=String(form.get("username")||"").trim(),password=String(form.get("password")||"");
          if(!(await rateLimit(env,`login:${username.toLowerCase()}`,10,900)))return authPage(user,"masuk","Terlalu banyak percobaan masuk. Tunggu 15 menit.");
          const row=await env.DB.prepare("SELECT * FROM users WHERE username=? COLLATE NOCASE").bind(username).first();
          if(!row||row.banned||!timingEq(await hashPass(password,row.salt),row.pass_hash))return authPage(user,"masuk","Username atau kata sandi salah.");
          return redirect("/dashboard",{"set-cookie":await makeSession(env,row.id)});
        }
        if(!user)return redirect("/masuk");
        if(!needCsrf())return html(layout({title:"Ditolak",user,content:"<h1>Permintaan ditolak</h1><p>Token keamanan tidak cocok. Muat ulang halaman dan coba lagi.</p>"}),403);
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
