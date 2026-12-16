/*
 * Mode edit untuk halaman S3: semua paragraf, judul, daftar, dan kutipan bisa
 * diedit langsung di halaman. Tabel, skrip, menu, dan isi buatan JavaScript dikunci.
 *
 * Cara kerja
 * - Menu admin muncul bila URL memuat ?admin atau token sudah tersimpan.
 * - "Edit halaman" mengambil file sumber terbaru dari GitHub, lalu mencocokkan
 *   setiap blok teks di layar dengan blok yang sama di file sumber. Hanya blok yang
 *   cocok persis yang bisa diedit; sisanya dikunci.
 * - Editan disimpan sebagai DRAF di peramban (localStorage), per blok.
 * - "Terbitkan" mengambil file terbaru lagi, mengganti isi blok yang diedit saja
 *   (bagian lain file tidak disentuh sama sekali), lalu membuat satu commit di main.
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
  const KUNCI_TOKEN = 'cms-token', KUNCI_DRAF = 'cms-draf2:' + PATH;

  const BLOK = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BLOCKQUOTE', 'DL', 'FIGCAPTION']);
  const KUNCI_TAG = new Set(['TABLE', 'SCRIPT', 'STYLE', 'NAV', 'HEADER', 'FOOTER', 'BUTTON', 'SELECT', 'SVG', 'TEMPLATE', 'IFRAME', 'FORM', 'NOSCRIPT', 'TEXTAREA']);
  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param']);
  const RAW = new Set(['script', 'style', 'textarea', 'title']);

  const params = new URLSearchParams(location.search);
  const token = () => localStorage.getItem(KUNCI_TOKEN) || '';
  if (!params.has('admin') && !token()) return;

  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const teksDari = html => { const t = document.createElement('template'); t.innerHTML = html; return norm(t.content.textContent); };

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
        if (KUNCI_TAG.has(T) || T === 'NAV' || T === 'FORM') stack.forEach(s => { s.adaKunci = true; });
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
          e.inner = src.slice(e.openEnd, e.closeStart);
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
  const jumlahDraf = () => Object.keys(bacaDraf()).length;

  // ---------- Gaya & panel ----------
  const css = document.createElement('style');
  css.textContent = `
    .cms-bar{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9999;display:flex;flex-direction:column;gap:8px;align-items:flex-end;font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    .cms-panel{background:#0f1f4b;color:#fff;border-radius:12px;padding:10px;box-shadow:0 6px 24px rgba(0,0,0,.25);display:flex;flex-wrap:wrap;gap:6px;max-width:min(92vw,560px);justify-content:flex-end}
    .cms-panel button{font:600 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}
    .cms-panel button:hover{background:rgba(255,255,255,.22)}
    .cms-panel button.utama{background:#c9a84c;border-color:#c9a84c;color:#0f1f4b}
    .cms-panel button.bahaya{border-color:#f3a6a0;color:#ffd6d2}
    .cms-panel .sep{width:1px;background:rgba(255,255,255,.25);margin:0 2px}
    .cms-status{background:#fff;color:#0d1b3e;border:1px solid #dfe6f3;border-radius:10px;padding:8px 12px;max-width:min(92vw,560px);box-shadow:0 4px 16px rgba(0,0,0,.12)}
    .cms-status.ok{border-color:#9bd3b0;background:#e7f6ec;color:#0f4d29}
    .cms-status.err{border-color:#f3c6c2;background:#fdeceb;color:#7a1414}
    .cms-status.warn{border-color:#ecd9a6;background:#fdf6e3;color:#5b410a}
    .cms-status code{font-size:12px}
    .cms-on [data-cms-ok]{outline:1px dashed rgba(201,168,76,.75);outline-offset:3px;border-radius:2px;cursor:text}
    .cms-on [data-cms-ok]:focus{outline:2px solid #c9a84c;background:rgba(201,168,76,.06)}
    [data-cms-draf]{background:rgba(232,208,138,.28);box-shadow:-4px 0 0 #c9a84c}
  `;
  document.head.appendChild(css);

  const bar = document.createElement('div');
  bar.className = 'cms-bar';
  bar.innerHTML = '<div class="cms-status" hidden></div><div class="cms-panel"></div>';
  document.body.appendChild(bar);
  const panel = bar.querySelector('.cms-panel'), status = bar.querySelector('.cms-status');
  const pesan = (teks, jenis = '') => { status.hidden = !teks; status.className = 'cms-status ' + jenis; status.innerHTML = teks; };

  // ---------- Pasang draf saat halaman dibuka ----------
  let LAYAR = blokLayar();
  const asliTeks = new WeakMap();   // teks asli (versi terbit) setiap blok, sebelum draf dipasang
  LAYAR.forEach(b => asliTeks.set(b.el, norm(b.el.textContent)));
  (() => {
    const d = bacaDraf();
    Object.entries(d).forEach(([k, v]) => {
      const kand = LAYAR.filter(b => b.pane === v.pane && b.tag === v.tag && asliTeks.get(b.el) === v.baseText && !b.el.hasAttribute('data-cms-draf'));
      const b = kand.find(x => LAYAR.indexOf(x) === v.liveIdx) || kand[0];
      if (!b) return;
      b.el.innerHTML = v.html;
      b.el.setAttribute('data-cms-draf', k);
    });
  })();

  let editing = false;
  function tombol(label, fn, cls = '', judul = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; if (cls) b.className = cls; if (judul) b.title = judul;
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', fn);
    return b;
  }
  const sep = () => Object.assign(document.createElement('span'), { className: 'sep' });
  const cmd = (c, v = null) => () => { document.execCommand(c, false, v); simpanAktif(); };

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
      tombol('B', cmd('bold'), '', 'Tebal'), tombol('I', cmd('italic'), '', 'Miring'),
      tombol('🔗', tautan, '', 'Tautan'), tombol('↶', cmd('undo'), '', 'Urungkan'), sep(),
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
    LAYAR = blokLayar();
    LAYAR.forEach(b => { if (!asliTeks.has(b.el)) asliTeks.set(b.el, norm(b.el.textContent)); });
    const n = cocokkan(LAYAR, sumber, b => asliTeks.get(b.el));
    LAYAR.forEach((b, i) => {
      if (!b.src) return;
      b.el.setAttribute('data-cms-ok', '');
      b.el.contentEditable = 'true';
      b.el._cms = { b, i };
      b.el.addEventListener('input', simpanAktif);
      if (/^(P|H\d|FIGCAPTION)$/.test(b.tag)) b.el.addEventListener('keydown', enterJadiBaris);
    });
    editing = true;
    document.documentElement.classList.add('cms-on');
    pesan(`Mode edit: ${n} blok teks bisa diedit (bergaris putus-putus) di semua bagian. Tabel dan isi buatan skrip dikunci. Setiap ketikan tersimpan sebagai draf di peramban ini.`, 'warn');
    gambarPanel();
  }

  function enterJadiBaris(e) {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); document.execCommand('insertLineBreak'); }
  }

  function simpanAktif(e) {
    const el = e && e.currentTarget && e.currentTarget._cms ? e.currentTarget
      : (document.getSelection().anchorNode && (document.getSelection().anchorNode.nodeType === 1 ? document.getSelection().anchorNode : document.getSelection().anchorNode.parentElement).closest('[data-cms-ok]'));
    if (!el || !el._cms) return;
    const { b, i } = el._cms, d = bacaDraf();
    const k = b.pane + '#' + b.src.idx;
    const html = bersihkan(el.innerHTML, b.tag);
    if (html.replace(/\s+/g, '') === b.src.inner.replace(/\s+/g, '')) {
      delete d[k]; el.removeAttribute('data-cms-draf');
    } else {
      d[k] = { pane: b.pane, tag: b.tag, idx: b.src.idx, liveIdx: i, baseText: asliTeks.get(el), baseInner: b.src.inner, html };
      el.setAttribute('data-cms-draf', k);
    }
    tulisDraf(d);
    clearTimeout(simpanAktif.t); simpanAktif.t = setTimeout(gambarPanel, 300);
  }

  function selesai() {
    document.querySelectorAll('[data-cms-ok]').forEach(el => {
      el.removeAttribute('contenteditable'); el.removeAttribute('data-cms-ok');
      el.removeEventListener('input', simpanAktif); el.removeEventListener('keydown', enterJadiBaris);
    });
    editing = false;
    document.documentElement.classList.remove('cms-on');
    pesan(jumlahDraf() ? 'Pratinjau. Blok berlatar kuning adalah draf yang belum terbit; hanya terlihat di peramban ini.' : '', 'warn');
    gambarPanel();
  }

  function buang() {
    if (!confirm(`Buang ${jumlahDraf()} blok draf? Isinya kembali ke versi yang sedang terbit.`)) return;
    const d = bacaDraf();
    document.querySelectorAll('[data-cms-draf]').forEach(el => {
      const v = d[el.getAttribute('data-cms-draf')];
      if (v) el.innerHTML = v.baseInner;
      el.removeAttribute('data-cms-draf');
    });
    tulisDraf({}); pesan('Draf dibuang.', 'ok'); gambarPanel();
  }

  function tautan() {
    const url = prompt('Alamat tautan (https://…):');
    if (url) { document.execCommand('createLink', false, url); simpanAktif(); }
  }

  // Rapikan HTML hasil contentEditable
  function bersihkan(html, tag) {
    const t = document.createElement('template');
    t.innerHTML = html;
    const c = t.content;
    c.querySelectorAll('[contenteditable],[data-cms-ok],[data-cms-draf]').forEach(e => { e.removeAttribute('contenteditable'); e.removeAttribute('data-cms-ok'); e.removeAttribute('data-cms-draf'); });
    c.querySelectorAll('[style]').forEach(e => e.removeAttribute('style'));
    c.querySelectorAll('font, span:not([class]):not([id])').forEach(e => e.replaceWith(...e.childNodes));
    c.querySelectorAll('b').forEach(e => { const s = document.createElement('strong'); s.append(...e.childNodes); e.replaceWith(s); });
    c.querySelectorAll('i').forEach(e => { const s = document.createElement('em'); s.append(...e.childNodes); e.replaceWith(s); });
    if (/^(P|H\d|FIGCAPTION)$/.test(tag)) c.querySelectorAll('div,p').forEach(e => { e.before(document.createElement('br')); e.replaceWith(...e.childNodes); });
    return t.innerHTML.replace(/(<br>)+$/, '');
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
    const d = bacaDraf(), n = Object.keys(d).length;
    if (!n) { pesan('Tidak ada draf untuk diterbitkan.', 'warn'); return; }
    if (!confirm(`Terbitkan ${n} blok yang diedit? Perubahan akan menjadi satu commit di ${REPO}/${BRANCH} (${PATH}) dan tampil publik dalam 1–2 menit.`)) return;

    for (let coba = 1; coba <= 2; coba++) {
      try {
        pesan('Mengambil versi terbaru dari GitHub…');
        const { commit, teks } = await ambilFile();
        const sumber = blokSumber(teks);
        const ganti = [], bentrok = [];
        Object.entries(d).forEach(([k, v]) => {
          let s = sumber[v.idx];
          if (!(s && s.tag.toUpperCase() === v.tag && norm(s.inner) === norm(v.baseInner))) {
            const kand = sumber.filter(x => x.pane === v.pane && x.tag.toUpperCase() === v.tag && norm(x.inner) === norm(v.baseInner));
            s = kand.length === 1 ? kand[0] : null;
          }
          if (s) ganti.push({ k, s, html: v.html }); else bentrok.push(k);
        });
        if (bentrok.length) {
          const lanjut = ganti.length && confirm(`${bentrok.length} blok sudah berubah di GitHub sejak draf dimulai (mungkin diedit dari laptop), jadi tidak akan ditimpa.\n\nOK = terbitkan ${ganti.length} blok lainnya saja.\nBatal = jangan terbitkan apa pun.`);
          if (!lanjut) { pesan(`Tidak diterbitkan. ${bentrok.length} blok bentrok; draf tetap tersimpan.`, 'warn'); gambarPanel(); return; }
        }
        let baru = teks;
        ganti.sort((a, b) => b.s.openEnd - a.s.openEnd).forEach(g => { baru = baru.slice(0, g.s.openEnd) + g.html + baru.slice(g.s.closeStart); });

        pesan('Membuat commit…');
        const c = await gh(`${R}/git/commits/${commit}`);
        const blob = await gh(`${R}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: baru, encoding: 'utf-8' }) });
        const tree = await gh(`${R}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: c.tree.sha, tree: [{ path: PATH, mode: '100644', type: 'blob', sha: blob.sha }] }) });
        const cm = await gh(`${R}/git/commits`, { method: 'POST', body: JSON.stringify({ message: `S3: edit ${ganti.length} blok teks di ${PATH} dari mode edit`, tree: tree.sha, parents: [commit] }) });
        await gh(`${R}/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: cm.sha, force: false }) });

        const sisa = bacaDraf();
        ganti.forEach(g => {
          delete sisa[g.k];
          const el = document.querySelector(`[data-cms-draf="${CSS.escape(g.k)}"]`);
          if (el) { el.removeAttribute('data-cms-draf'); asliTeks.set(el, teksDari(g.html)); }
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
  window.__cms = { blokSumber, blokLayar, cocokkan, PATH };

  gambarPanel();
  if (jumlahDraf()) pesan(`Ada ${jumlahDraf()} blok draf yang belum terbit (berlatar kuning, hanya terlihat di peramban ini).`, 'warn');
})();
