/*
 * Mode edit untuk halaman S3: semua paragraf, judul, daftar, dan kutipan bisa
 * diedit langsung di halaman. Tabel, skrip, menu, dan isi buatan JavaScript dikunci.
 *
 * Cara kerja
 * - Menu admin muncul bila URL memuat ?admin atau token sudah tersimpan.
 * - "Edit halaman" mengambil file sumber terbaru dari GitHub, lalu mencocokkan
 *   setiap blok teks di layar dengan blok yang sama di file sumber. Hanya blok yang
 *   cocok persis yang bisa diedit; sisanya dikunci.
 * - Satu blok sumber boleh berubah bentuk saat diedit (paragraf → daftar, dipecah
 *   jadi beberapa paragraf, dst.). Semua elemen hasilnya disebut satu "grup".
 * - Editan disimpan sebagai DRAF di peramban (localStorage), per grup.
 * - "Terbitkan" mengambil file terbaru lagi, mengganti blok yang diedit saja
 *   (bagian lain file tidak disentuh), lalu membuat satu commit di main.
 *   Blok yang sudah berubah di GitHub sejak draf dimulai tidak ditimpa diam-diam.
 * - Token GitHub (fine-grained, hanya repo htmlfiles, Contents: Read and write)
 *   disimpan di peramban ini saja.
 */
(() => {
  const OWNER = 'ansyaku', REPO = 'htmlfiles', BRANCH = 'main', API = 'https://api.github.com';
  const PATH = (() => {
    let p = decodeURIComponent(location.pathname);
    const i = p.indexOf('/' + REPO + '/');
    p = i >= 0 ? p.slice(i + REPO.length + 2) : p.replace(/^\//, '');
    return p.endsWith('/') || p === '' ? p + 'index.html' : p;
  })();
  const KUNCI_TOKEN = 'cms-token', KUNCI_DRAF = 'cms-draf3:' + PATH;

  const BLOK = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BLOCKQUOTE', 'DL', 'FIGCAPTION']);
  const KUNCI_TAG = new Set(['TABLE', 'SCRIPT', 'STYLE', 'NAV', 'HEADER', 'FOOTER', 'BUTTON', 'SELECT', 'SVG', 'TEMPLATE', 'IFRAME', 'FORM', 'NOSCRIPT', 'TEXTAREA']);
  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param']);
  const RAW = new Set(['script', 'style', 'textarea', 'title']);
  const SEBARIS = /^(P|H\d|FIGCAPTION)$/;   // blok tanpa butir: Enter = paragraf baru

  const params = new URLSearchParams(location.search);
  const token = () => localStorage.getItem(KUNCI_TOKEN) || '';
  if (!params.has('admin') && !token()) return;

  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const rapat = s => (s || '').replace(/\s+/g, '');
  const fragmen = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
  const teksDari = html => norm(fragmen(html).textContent);

  // ---------- Blok di layar ----------
  function blokLayar() {
    const hasil = [];
    document.querySelectorAll([...BLOK].join(',')).forEach(el => {
      if (el.closest('.cms-bar')) return;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        if (BLOK.has(a.tagName) || KUNCI_TAG.has(a.tagName.toUpperCase())) return;
      }
      if (el.querySelector('table,script,iframe,button,select,svg,nav,form,textarea')) return;
      const pane = el.closest('.pane');
      hasil.push({ el, tag: el.tagName, pane: pane ? pane.id : '' });
    });
    return hasil;
  }

  // ---------- Blok di file sumber (tokenizer sederhana, mencatat posisi teks) ----------
  function blokSumber(src) {
    const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
    const stack = [], hasil = [];
    let m;
    while ((m = re.exec(src))) {
      if (m[0].startsWith('<!--')) continue;
      const tutup = m[1] === '/', tag = m[2].toLowerCase(), attrs = m[3] || '';
      if (!tutup) {
        const atas = stack[stack.length - 1];
        const cls = (/\bclass\s*=\s*"([^"]*)"/.exec(attrs) || [])[1] || '';
        const id = (/\bid\s*=\s*"([^"]*)"/.exec(attrs) || [])[1] || '';
        const T = tag.toUpperCase();
        const e = {
          tag, start: m.index, openEnd: m.index + m[0].length,
          pane: /(^|\s)pane(\s|$)/.test(cls) ? id : (atas ? atas.pane : ''),
          terkunci: !!(atas && atas.terkunci) || KUNCI_TAG.has(T),
          dalamBlok: !!(atas && (atas.dalamBlok || BLOK.has(atas.tag.toUpperCase()))),
          adaKunci: false
        };
        e.calon = BLOK.has(T) && !e.terkunci && !e.dalamBlok;
        if (VOID.has(tag) || /\/\s*$/.test(attrs)) continue;
        if (KUNCI_TAG.has(T)) stack.forEach(s => { s.adaKunci = true; });
        if (RAW.has(tag)) {
          const akhir = src.toLowerCase().indexOf('</' + tag, re.lastIndex);
          if (akhir < 0) break;
          re.lastIndex = akhir;
        }
        stack.push(e);
      } else {
        let i = stack.length - 1;
        while (i >= 0 && stack[i].tag !== tag) i--;
        if (i < 0) continue;                       // penutup tanpa pembuka: abaikan
        while (stack.length - 1 > i) stack.pop();  // elemen yang ditutup implisit: tidak bisa diedit
        const e = stack.pop();
        if (e.calon && !e.adaKunci) {
          e.closeStart = m.index;
          e.end = m.index + m[0].length;
          e.inner = src.slice(e.openEnd, e.closeStart);
          e.outer = src.slice(e.start, e.end);
          hasil.push(e);
        }
      }
    }
    hasil.sort((a, b) => a.start - b.start);
    hasil.forEach((s, i) => { s.idx = i; });
    return hasil;
  }

  // Cocokkan blok layar dengan blok sumber: urut per bagian, tag dan teks harus sama persis
  function cocokkan(layar, sumber, teksAsli) {
    const perPane = {};
    sumber.forEach(s => { (perPane[s.pane] ||= []).push(s); });
    const ptr = {};
    let n = 0;
    layar.forEach(b => {
      delete b.src;
      const daftar = perPane[b.pane] || [], t = teksAsli(b);
      if (!t) return;
      const j = ptr[b.pane] || 0;
      for (let k = j; k < daftar.length && k < j + 400; k++) {
        const s = daftar[k];
        if (s.tag.toUpperCase() === b.tag && teksDari(s.inner) === t) { b.src = s; ptr[b.pane] = k + 1; n++; return; }
      }
    });
    return n;
  }

  // ---------- Draf ----------
  const bacaDraf = () => { try { return JSON.parse(localStorage.getItem(KUNCI_DRAF)) || {}; } catch { return {}; } };
  const tulisDraf = d => Object.keys(d).length ? localStorage.setItem(KUNCI_DRAF, JSON.stringify(d)) : localStorage.removeItem(KUNCI_DRAF);
  const KUNCI_DRAF_LAMA = 'cms-draf2:' + PATH;
  const bacaLama = () => { try { return JSON.parse(localStorage.getItem(KUNCI_DRAF_LAMA)) || {}; } catch { return {}; } };
  const jumlahDraf = () => Object.keys({ ...bacaLama(), ...bacaDraf() }).length;
  // Draf versi lama menyimpan isi dalam blok saja; ubah ke format baru (blok utuh) begitu file sumber ada
  function migrasi(sumber) {
    const lama = bacaLama(), d = bacaDraf();
    Object.entries(lama).forEach(([k, v]) => {
      let s = sumber[v.idx];
      if (!(s && norm(s.inner) === norm(v.baseInner))) {
        const kand = sumber.filter(x => x.pane === v.pane && norm(x.inner) === norm(v.baseInner));
        s = kand.length === 1 ? kand[0] : null;
      }
      if (!s) return;
      d[k] = { pane: v.pane, tag: v.tag, idx: s.idx, liveIdx: v.liveIdx, baseText: v.baseText, baseOuter: s.outer,
               html: s.outer.slice(0, s.openEnd - s.start) + v.html + s.outer.slice(s.closeStart - s.start) };
      delete lama[k];
    });
    tulisDraf(d);
    Object.keys(lama).length ? localStorage.setItem(KUNCI_DRAF_LAMA, JSON.stringify(lama)) : localStorage.removeItem(KUNCI_DRAF_LAMA);
  }

  // ---------- Gaya & panel ----------
  const css = document.createElement('style');
  css.textContent = `
    .cms-bar{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9999;display:flex;flex-direction:column;gap:8px;align-items:flex-end;font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    .cms-panel{background:#0f1f4b;color:#fff;border-radius:12px;padding:10px;box-shadow:0 6px 24px rgba(0,0,0,.25);display:flex;flex-wrap:wrap;gap:6px;max-width:min(92vw,640px);justify-content:flex-end}
    .cms-panel button{font:600 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer;min-width:34px}
    .cms-panel button:hover{background:rgba(255,255,255,.22)}
    .cms-panel button.utama{background:#c9a84c;border-color:#c9a84c;color:#0f1f4b}
    .cms-panel button.bahaya{border-color:#f3a6a0;color:#ffd6d2}
    .cms-panel .sep{width:1px;background:rgba(255,255,255,.25);margin:0 2px}
    .cms-status{background:#fff;color:#0d1b3e;border:1px solid #dfe6f3;border-radius:10px;padding:8px 12px;max-width:min(92vw,640px);box-shadow:0 4px 16px rgba(0,0,0,.12)}
    .cms-status.ok{border-color:#9bd3b0;background:#e7f6ec;color:#0f4d29}
    .cms-status.err{border-color:#f3c6c2;background:#fdeceb;color:#7a1414}
    .cms-status.warn{border-color:#ecd9a6;background:#fdf6e3;color:#5b410a}
    .cms-status code{font-size:12px}
    .cms-on [data-cms-grp]{outline:1px dashed rgba(201,168,76,.75);outline-offset:3px;border-radius:2px;cursor:text}
    .cms-on [data-cms-grp]:focus{outline:2px solid #c9a84c;background:rgba(201,168,76,.06)}
    .cms-on [data-cms-grp]:empty::before{content:"Ketik di sini…";color:#9aa7c0}
    [data-cms-draf]{background:rgba(232,208,138,.28);box-shadow:-4px 0 0 #c9a84c}
  `;
  document.head.appendChild(css);

  const bar = document.createElement('div');
  bar.className = 'cms-bar';
  bar.innerHTML = '<div class="cms-status" hidden></div><div class="cms-panel"></div>';
  document.body.appendChild(bar);
  const panel = bar.querySelector('.cms-panel'), status = bar.querySelector('.cms-status');
  const pesan = (teks, jenis = '') => { status.hidden = !teks; status.className = 'cms-status ' + jenis; status.innerHTML = teks; };

  // ---------- Grup ----------
  const anggota = k => [...document.querySelectorAll(`[data-cms-grp="${CSS.escape(k)}"]`)];
  const sumberGrup = new Map();   // k -> blok sumber (saat mode edit)
  let editing = false;

  // Ganti satu elemen dengan isi HTML (bisa beberapa elemen); kembalikan elemen-elemen barunya
  function gantiDengan(el, html) {
    const f = fragmen(html), baru = [...f.children];
    el.replaceWith(f);
    return baru;
  }

  // Salin atribut tampilan (class, dir, lang) dari blok asal ke blok baru; id tidak disalin
  function salinKelas(dari, ke) {
    ['class', 'dir', 'lang'].forEach(a => { if (dari.hasAttribute(a)) ke.setAttribute(a, dari.getAttribute(a)); });
  }

  function siapkan(el, k) {
    el.setAttribute('data-cms-grp', k);
    if (editing) {
      el.contentEditable = 'true';
      el.addEventListener('input', masukan);
      el.addEventListener('keydown', tombolKetik);
      el.addEventListener('paste', tempelPolos);
    }
  }
  function lepaskan(el) {
    el.removeAttribute('contenteditable');
    el.removeEventListener('input', masukan);
    el.removeEventListener('keydown', tombolKetik);
    el.removeEventListener('paste', tempelPolos);
  }

  // ---------- Pasang draf saat halaman dibuka ----------
  const asliTeks = new WeakMap();   // teks asli (versi terbit) setiap blok, sebelum draf dipasang
  (() => {
    const L = blokLayar();
    L.forEach(b => asliTeks.set(b.el, norm(b.el.textContent)));
    Object.entries(bacaDraf()).forEach(([k, v]) => {
      const kand = L.filter(b => b.pane === v.pane && b.tag === v.tag && asliTeks.get(b.el) === v.baseText && b.el.isConnected && !b.el.hasAttribute('data-cms-grp'));
      const b = kand.find(x => L.indexOf(x) === v.liveIdx) || kand[0];
      if (!b) return;
      gantiDengan(b.el, v.html).forEach(e => { e.setAttribute('data-cms-draf', k); e.setAttribute('data-cms-grp', k); });
    });
    Object.entries(bacaLama()).forEach(([k, v]) => {
      const kand = L.filter(b => b.pane === v.pane && b.tag === v.tag && asliTeks.get(b.el) === v.baseText && b.el.isConnected && !b.el.hasAttribute('data-cms-grp'));
      const b = kand.find(x => L.indexOf(x) === v.liveIdx) || kand[0];
      if (!b) return;
      b.el.innerHTML = v.html; b.el.setAttribute('data-cms-draf', k); b.el.setAttribute('data-cms-grp', k);
    });
  })();

  function tombol(label, fn, cls = '', judul = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; if (cls) b.className = cls; if (judul) b.title = judul;
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', fn);
    return b;
  }
  const sep = () => Object.assign(document.createElement('span'), { className: 'sep' });

  function gambarPanel() {
    panel.innerHTML = '';
    if (!token()) { panel.append(tombol('🔑 Masuk (token GitHub)', masuk, 'utama')); return; }
    const n = jumlahDraf();
    if (!editing) {
      panel.append(tombol('✏️ Edit halaman', mulai, 'utama'));
      if (n) panel.append(tombol(`🚀 Terbitkan (${n} blok)`, terbitkan), tombol('Buang draf', buang, 'bahaya'));
      panel.append(sep(), tombol('Keluar', keluar, '', 'Hapus token dari peramban ini'));
      return;
    }
    panel.append(
      tombol('B', format('bold'), '', 'Tebal (Cmd/Ctrl+B)'),
      tombol('I', format('italic'), '', 'Miring (Cmd/Ctrl+I)'),
      tombol('🔗', tautan, '', 'Tautan'),
      sep(),
      tombol('•', () => jadiDaftar('UL'), '', 'Bullet: ubah paragraf jadi daftar bertitik, atau ubah daftar bernomor jadi bertitik'),
      tombol('1.', () => jadiDaftar('OL'), '', 'Numbering: ubah paragraf jadi daftar bernomor, atau ubah daftar bertitik jadi bernomor'),
      tombol('⇥', () => jorok('indent'), '', 'Jorokkan butir (jadi sub-butir) — atau Tab'),
      tombol('⇤', () => jorok('outdent'), '', 'Kembalikan butir ke tingkat atas — atau Shift+Tab'),
      tombol('¶', paragrafBaru, '', 'Paragraf baru di bawah'),
      tombol('↶', format('undo'), '', 'Urungkan'),
      sep(),
      tombol('👁 Pratinjau', selesai, '', 'Tutup mode edit; draf tetap tersimpan'),
      tombol(`🚀 Terbitkan${n ? ` (${n})` : ''}`, terbitkan, 'utama')
    );
  }

  function masuk() {
    const t = prompt('Tempel token GitHub (fine-grained, hanya repo htmlfiles, izin Contents: Read and write).\nToken disimpan di peramban ini saja.');
    if (!t) return;
    localStorage.setItem(KUNCI_TOKEN, t.trim());
    pesan('Token tersimpan di peramban ini.', 'ok'); gambarPanel();
  }
  function keluar() {
    if (!confirm('Hapus token dari peramban ini? Draf tidak ikut terhapus.')) return;
    localStorage.removeItem(KUNCI_TOKEN); pesan('Token dihapus.', 'ok'); gambarPanel();
  }

  // ---------- Mode edit ----------
  async function mulai() {
    pesan('Mengambil versi terbaru dari GitHub…');
    let sumber;
    try { sumber = blokSumber((await ambilFile()).teks); }
    catch (e) { pesan('Gagal mengambil dari GitHub: ' + e.message, 'err'); return; }
    migrasi(sumber);
    editing = true;
    sumberGrup.clear();
    const d = bacaDraf();
    // Grup yang sudah jadi draf: cari blok sumbernya (indeks tersimpan, atau cari isinya)
    Object.entries(d).forEach(([k, v]) => {
      let s = sumber[v.idx];
      if (!(s && rapat(s.outer) === rapat(v.baseOuter))) { const kand = sumber.filter(x => x.pane === v.pane && rapat(x.outer) === rapat(v.baseOuter)); s = kand.length === 1 ? kand[0] : null; }
      if (s) sumberGrup.set(k, s);
    });
    const L = blokLayar().filter(b => !b.el.hasAttribute('data-cms-grp'));
    L.forEach(b => { if (!asliTeks.has(b.el)) asliTeks.set(b.el, norm(b.el.textContent)); });
    let n = cocokkan(L, sumber, b => asliTeks.get(b.el));
    L.forEach((b, i) => {
      if (!b.src) return;
      const k = b.pane + '#' + b.src.idx;
      sumberGrup.set(k, b.src);
      b.el._cmsLive = i;
      siapkan(b.el, k);
    });
    document.querySelectorAll('[data-cms-grp]').forEach(el => siapkan(el, el.getAttribute('data-cms-grp')));
    n += Object.keys(d).length;
    document.documentElement.classList.add('cms-on');
    pesan(`Mode edit: ${n} blok teks bisa diedit (bergaris putus-putus). Enter = paragraf baru, Shift+Enter = baris baru. Tabel dan isi buatan skrip dikunci. Setiap ketikan tersimpan sebagai draf di peramban ini.`, 'warn');
    gambarPanel();
  }

  // Elemen grup tempat kursor berada
  function hostAktif() {
    const s = document.getSelection();
    if (!s || !s.anchorNode) return null;
    const n = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement;
    return n && n.closest('[data-cms-grp]');
  }
  function kursorDi(el, akhir = false) {
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el); r.collapse(!akhir);
    const s = document.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  const format = c => () => { const h = hostAktif(); document.execCommand(c, false, null); if (h) simpan(h.getAttribute('data-cms-grp')); };

  function tautan() {
    const h = hostAktif();
    if (!h) return pesan('Pilih dulu teks yang mau dijadikan tautan.', 'warn');
    const url = prompt('Alamat tautan (https://…):');
    if (url) { document.execCommand('createLink', false, url); simpan(h.getAttribute('data-cms-grp')); }
  }

  // Bullet / numbering
  function jadiDaftar(jenis) {
    const h = hostAktif();
    if (!h) return pesan('Klik dulu di paragraf atau daftar yang mau diubah.', 'warn');
    const k = h.getAttribute('data-cms-grp');
    let baru;
    if (h.tagName === 'UL' || h.tagName === 'OL') {
      if (h.tagName === jenis) {
        // Matikan daftar: butir jadi paragraf (sub-butir ikut jadi paragraf)
        const kls = h.getAttribute('class') ? ` class="${h.getAttribute('class').replace(/"/g, '&quot;')}"` : '';
        const p = [...h.querySelectorAll('li')].map(li => {
          const c = li.cloneNode(true); c.querySelectorAll('ul,ol').forEach(x => x.remove());
          return `<p${kls}>${c.innerHTML.trim()}</p>`;
        }).join('');
        baru = gantiDengan(h, p || '<p></p>');
      } else {
        const el = document.createElement(jenis);
        [...h.attributes].forEach(a => { if (!/^(contenteditable|data-cms-|style$)/.test(a.name)) el.setAttribute(a.name, a.value); });
        el.append(...h.childNodes);
        h.replaceWith(el); baru = [el];
      }
    } else if (h.tagName === 'P') {
      // Paragraf jadi daftar; tiap baris (Shift+Enter) jadi satu butir
      const butir = h.innerHTML.split(/<br\s*\/?>/i).map(s => s.trim()).filter(Boolean);
      const asal = h.cloneNode(false);
      baru = gantiDengan(h, `<${jenis.toLowerCase()}>${(butir.length ? butir : ['']).map(s => `<li>${s}</li>`).join('')}</${jenis.toLowerCase()}>`);
      salinKelas(asal, baru[0]);
    } else {
      return pesan('Bullet/numbering hanya untuk paragraf atau daftar, bukan judul.', 'warn');
    }
    baru.forEach(e => siapkan(e, k));
    if (baru[0]) kursorDi(baru[0].querySelector('li') || baru[0], true);
    simpan(k);
  }

  function jorok(arah) {
    const h = hostAktif();
    if (!h || !(h.tagName === 'UL' || h.tagName === 'OL')) return pesan('Jorok hanya untuk butir daftar.', 'warn');
    const s = document.getSelection(), n = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
    const li = n && n.closest('li');
    if (!li) return;
    if (arah === 'indent') {
      const kakak = li.previousElementSibling;
      if (!kakak) return pesan('Butir pertama tidak bisa dijorokkan.', 'warn');
      let sub = [...kakak.children].reverse().find(c => c.tagName === li.parentElement.tagName);
      if (!sub) { sub = document.createElement(li.parentElement.tagName); kakak.append(sub); }
      sub.append(li);
    } else {
      const induk = li.parentElement, liAtas = induk.parentElement && induk.parentElement.closest('li');
      if (!liAtas || !h.contains(liAtas)) return; // sudah di tingkat atas
      // butir sesudahnya ikut menjadi anak butir ini
      const adik = [];
      for (let x = li.nextElementSibling; x; x = x.nextElementSibling) adik.push(x);
      if (adik.length) { const sub = document.createElement(induk.tagName); sub.append(...adik); li.append(sub); }
      liAtas.after(li);
      if (!induk.children.length) induk.remove();
    }
    kursorDi(li, true);
    simpan(h.getAttribute('data-cms-grp'));
  }

  function paragrafBaru() {
    const h = hostAktif();
    if (!h) return pesan('Klik dulu di blok yang mau ditambah paragraf di bawahnya.', 'warn');
    const p = document.createElement('p');
    if (h.tagName === 'P') salinKelas(h, p);
    h.after(p);
    siapkan(p, h.getAttribute('data-cms-grp'));
    kursorDi(p);
    simpan(h.getAttribute('data-cms-grp'));
  }

  function tombolKetik(e) {
    const h = e.currentTarget, k = h.getAttribute('data-cms-grp');
    if (e.isComposing) return;
    // Tab / Shift+Tab di daftar
    if (e.key === 'Tab' && (h.tagName === 'UL' || h.tagName === 'OL')) { e.preventDefault(); jorok(e.shiftKey ? 'outdent' : 'indent'); return; }
    if (e.key === 'Enter' && SEBARIS.test(h.tagName)) {
      e.preventDefault();
      if (e.shiftKey) { document.execCommand('insertLineBreak'); return; }
      // Pecah: teks setelah kursor pindah ke paragraf baru
      const s = document.getSelection(), r = s.getRangeAt(0);
      r.deleteContents();
      const sisa = document.createRange();
      sisa.setStart(r.endContainer, r.endOffset); sisa.setEnd(h, h.childNodes.length);
      const f = sisa.extractContents();
      const p = document.createElement('p');
      if (h.tagName === 'P') salinKelas(h, p);
      p.append(f);
      if (!norm(p.textContent) && !p.querySelector('img')) p.innerHTML = '';
      h.after(p);
      siapkan(p, k);
      kursorDi(p);
      simpan(k);
      return;
    }
    // Backspace di paragraf kosong tambahan: hapus paragrafnya
    if (e.key === 'Backspace' && SEBARIS.test(h.tagName) && !norm(h.textContent) && anggota(k).length > 1) {
      e.preventDefault();
      const ang = anggota(k), i = ang.indexOf(h), tuju = ang[i - 1] || ang[i + 1];
      h.remove();
      if (tuju) kursorDi(tuju, true);
      simpan(k);
    }
  }

  function tempelPolos(e) {
    e.preventDefault();
    const t = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, t);
  }

  function masukan(e) { simpan(e.currentTarget.getAttribute('data-cms-grp')); }

  // Rapikan satu elemen hasil contentEditable menjadi HTML sumber
  function bersihkan(el) {
    const c = el.cloneNode(true);
    const semua = [c, ...c.querySelectorAll('*')];
    semua.forEach(e => { e.removeAttribute('contenteditable'); e.removeAttribute('data-cms-grp'); e.removeAttribute('data-cms-draf'); });
    c.querySelectorAll('span[style], font').forEach(e => e.removeAttribute('style'));
    c.querySelectorAll('font, span:not([class]):not([id])').forEach(e => e.replaceWith(...e.childNodes));
    c.querySelectorAll('b').forEach(e => { const s = document.createElement('strong'); s.append(...e.childNodes); e.replaceWith(s); });
    c.querySelectorAll('i').forEach(e => { const s = document.createElement('em'); s.append(...e.childNodes); e.replaceWith(s); });
    if (SEBARIS.test(c.tagName)) c.querySelectorAll('div,p').forEach(e => { e.before(document.createElement('br')); e.replaceWith(...e.childNodes); });
    if (c.tagName === 'UL' || c.tagName === 'OL') {
      // Anak langsung yang bukan <li> (sisa Enter di butir kosong) dibungkus jadi butir
      [...c.childNodes].forEach(x => {
        if (x.nodeType === 1 && x.tagName === 'LI') return;
        if (x.nodeType === 3 && !x.textContent.trim()) return;
        const li = document.createElement('li'); x.replaceWith(li); li.append(x.nodeType === 1 && /^(DIV|P)$/.test(x.tagName) ? [...x.childNodes].reduce((f, n) => (f.append(n), f), document.createDocumentFragment()) : x);
      });
      c.querySelectorAll('li').forEach(li => { li.innerHTML = li.innerHTML.replace(/(<br>)+$/, ''); });
    }
    c.innerHTML = c.innerHTML.replace(/(<br>)+$/, '');
    return c.outerHTML;
  }

  function simpan(k) {
    if (!k) return;
    const s = sumberGrup.get(k);
    if (!s) return;
    const ang = anggota(k), d = bacaDraf();
    const html = ang.map(bersihkan).join('\n');
    if (rapat(html) === rapat(s.outer)) {
      delete d[k]; ang.forEach(e => e.removeAttribute('data-cms-draf'));
    } else {
      const lama = d[k];
      const el0 = ang[0];
      d[k] = {
        pane: lama ? lama.pane : k.slice(0, k.lastIndexOf('#')), tag: lama ? lama.tag : s.tag.toUpperCase(), idx: s.idx,
        liveIdx: lama ? lama.liveIdx : (el0 && el0._cmsLive), baseText: lama ? lama.baseText : teksDari(s.inner),
        baseOuter: s.outer, html
      };
      ang.forEach(e => e.setAttribute('data-cms-draf', k));
    }
    tulisDraf(d);
    clearTimeout(simpan.t); simpan.t = setTimeout(gambarPanel, 300);
  }

  function selesai() {
    document.querySelectorAll('[data-cms-grp]').forEach(el => {
      lepaskan(el);
      if (!el.hasAttribute('data-cms-draf')) el.removeAttribute('data-cms-grp');
    });
    editing = false;
    document.documentElement.classList.remove('cms-on');
    pesan(jumlahDraf() ? 'Pratinjau. Blok berlatar kuning adalah draf yang belum terbit; hanya terlihat di peramban ini.' : '', 'warn');
    gambarPanel();
  }

  function buang() {
    if (!confirm(`Buang ${jumlahDraf()} blok draf? Isinya kembali ke versi yang sedang terbit.`)) return;
    Object.entries(bacaDraf()).forEach(([k, v]) => {
      const ang = anggota(k);
      if (!ang.length) return;
      ang.slice(1).forEach(e => e.remove());
      gantiDengan(ang[0], v.baseOuter);
    });
    Object.entries(bacaLama()).forEach(([k, v]) => { anggota(k).forEach(el => { el.innerHTML = v.baseInner; el.removeAttribute('data-cms-draf'); el.removeAttribute('data-cms-grp'); }); });
    localStorage.removeItem(KUNCI_DRAF_LAMA);
    tulisDraf({}); pesan('Draf dibuang.', 'ok'); gambarPanel();
  }

  // ---------- GitHub ----------
  async function gh(url, opt = {}) {
    const res = await fetch(API + url, {
      ...opt, cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.headers || {}) }
    });
    if (!res.ok) {
      let m = res.status + ' ' + res.statusText;
      try { const j = await res.json(); if (j.message) m += ': ' + j.message; } catch {}
      if (res.status === 401) m += ' (token salah atau kedaluwarsa: klik Keluar lalu Masuk lagi)';
      if (res.status === 403 || res.status === 404) m += ' (cek izin token: repo htmlfiles, Contents: Read and write)';
      const err = new Error(m); err.status = res.status; throw err;
    }
    return res.json();
  }
  const b64keTeks = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));
  const R = `/repos/${OWNER}/${REPO}`;

  async function ambilFile() {
    const ref = await gh(`${R}/git/ref/heads/${BRANCH}`);
    const commit = ref.object.sha;
    const info = await gh(`${R}/contents/${PATH.split('/').map(encodeURIComponent).join('/')}?ref=${commit}`, { headers: { Accept: 'application/vnd.github.object+json' } });
    const blob = await gh(`${R}/git/blobs/${info.sha}`);
    return { commit, teks: b64keTeks(blob.content) };
  }

  async function terbitkan() {
    if (editing) selesai();
    if (!jumlahDraf()) { pesan('Tidak ada draf untuk diterbitkan.', 'warn'); return; }
    if (Object.keys(bacaLama()).length) {
      try { migrasi(blokSumber((await ambilFile()).teks)); } catch (e) { pesan('Gagal mengambil dari GitHub: ' + e.message, 'err'); return; }
    }
    const d = bacaDraf(), n = Object.keys(d).length;
    if (!n) { pesan('Tidak ada draf yang bisa diterbitkan (bloknya sudah berubah di GitHub).', 'warn'); return; }
    if (!confirm(`Terbitkan ${n} blok yang diedit? Perubahan akan menjadi satu commit di ${REPO}/${BRANCH} (${PATH}) dan tampil publik dalam 1–2 menit.`)) return;

    for (let coba = 1; coba <= 2; coba++) {
      try {
        pesan('Mengambil versi terbaru dari GitHub…');
        const { commit, teks } = await ambilFile();
        const sumber = blokSumber(teks);
        const ganti = [], bentrok = [];
        Object.entries(d).forEach(([k, v]) => {
          let s = sumber[v.idx];
          if (!(s && rapat(s.outer) === rapat(v.baseOuter))) {
            const kand = sumber.filter(x => x.pane === v.pane && rapat(x.outer) === rapat(v.baseOuter));
            s = kand.length === 1 ? kand[0] : null;
          }
          if (s) ganti.push({ k, s, html: v.html }); else bentrok.push(k);
        });
        if (bentrok.length) {
          const lanjut = ganti.length && confirm(`${bentrok.length} blok sudah berubah di GitHub sejak draf dimulai (mungkin diedit dari laptop), jadi tidak akan ditimpa.\n\nOK = terbitkan ${ganti.length} blok lainnya saja.\nBatal = jangan terbitkan apa pun.`);
          if (!lanjut) { pesan(`Tidak diterbitkan. ${bentrok.length} blok bentrok; draf tetap tersimpan.`, 'warn'); gambarPanel(); return; }
        }
        let baru = teks;
        ganti.sort((a, b) => b.s.start - a.s.start).forEach(g => { baru = baru.slice(0, g.s.start) + g.html + baru.slice(g.s.end); });

        pesan('Membuat commit…');
        const c = await gh(`${R}/git/commits/${commit}`);
        const blob = await gh(`${R}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: baru, encoding: 'utf-8' }) });
        const tree = await gh(`${R}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: c.tree.sha, tree: [{ path: PATH, mode: '100644', type: 'blob', sha: blob.sha }] }) });
        const cm = await gh(`${R}/git/commits`, { method: 'POST', body: JSON.stringify({ message: `S3: edit ${ganti.length} blok teks di ${PATH} dari mode edit`, tree: tree.sha, parents: [commit] }) });
        await gh(`${R}/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: cm.sha, force: false }) });

        const sisa = bacaDraf();
        ganti.forEach(g => {
          delete sisa[g.k];
          anggota(g.k).forEach(el => { el.removeAttribute('data-cms-draf'); el.removeAttribute('data-cms-grp'); asliTeks.set(el, norm(el.textContent)); });
        });
        tulisDraf(sisa);
        pesan(`Terbit ✓ ${ganti.length} blok (commit <code>${cm.sha.slice(0, 7)}</code>). Situs diperbarui dalam 1–2 menit. Di laptop, jalankan <code>git pull</code> sebelum mengedit htmlfiles.` + (bentrok.length ? ` ${bentrok.length} blok bentrok tetap jadi draf.` : ''), 'ok');
        gambarPanel();
        return;
      } catch (e) {
        if (e.status === 422 && coba === 1) continue;   // ada commit lain masuk di tengah jalan: ulangi sekali
        pesan('Gagal terbit: ' + e.message + '. Draf tetap tersimpan.', 'err');
        gambarPanel();
        return;
      }
    }
  }

  // Untuk uji otomatis
  window.__cms = { blokSumber, blokLayar, cocokkan, PATH, jadiDaftar, jorok, paragrafBaru, kursorDi, simpan };

  gambarPanel();
  if (jumlahDraf()) pesan(`Ada ${jumlahDraf()} blok draf yang belum terbit (berlatar kuning, hanya terlihat di peramban ini).`, 'warn');
})();
