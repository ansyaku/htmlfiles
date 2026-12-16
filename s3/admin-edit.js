/*
 * Mode edit sederhana untuk halaman S3.
 *
 * - Bagian yang boleh diedit diberi atribut data-cms="<nama>" pada <section>.
 * - Menu admin hanya muncul bila URL memuat ?admin atau token sudah tersimpan.
 * - Editan disimpan sebagai DRAF di peramban (localStorage). Tidak ada yang
 *   dikirim ke GitHub sampai tombol "Terbitkan" diklik.
 * - Terbitkan: ambil index.html terbaru dari GitHub, ganti isi bagian itu saja,
 *   lalu buat satu commit di main. Kalau bagian itu sudah berubah di GitHub
 *   sejak draf dimulai, kamu diminta memilih dulu.
 * - Token GitHub (fine-grained, hanya repo htmlfiles, izin Contents: Read and write)
 *   disimpan di peramban ini saja, tidak pernah masuk repo.
 */
(() => {
  const CFG = { owner: 'ansyaku', repo: 'htmlfiles', branch: 'main', path: 's3/index.html' };
  const KUNCI_TOKEN = 'cms-token';
  const kunciDraf = id => `cms-draf:${CFG.path}:${id}`;
  const API = 'https://api.github.com';

  const params = new URLSearchParams(location.search);
  const token = () => localStorage.getItem(KUNCI_TOKEN) || '';
  const regions = [...document.querySelectorAll('[data-cms]')];
  if (!regions.length) return;
  if (!params.has('admin') && !token()) return;

  // ---------- Gaya ----------
  const css = document.createElement('style');
  css.textContent = `
    .cms-bar{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9999;display:flex;flex-direction:column;gap:8px;align-items:flex-end;font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    .cms-panel{background:#0f1f4b;color:#fff;border-radius:12px;padding:10px;box-shadow:0 6px 24px rgba(0,0,0,.25);display:flex;flex-wrap:wrap;gap:6px;max-width:min(92vw,560px);justify-content:flex-end}
    .cms-panel button{font:600 13px/1 inherit;font-family:inherit;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;border-radius:8px;padding:8px 10px;cursor:pointer}
    .cms-panel button:hover{background:rgba(255,255,255,.22)}
    .cms-panel button.utama{background:#c9a84c;border-color:#c9a84c;color:#0f1f4b}
    .cms-panel button.bahaya{border-color:#f3a6a0;color:#ffd6d2}
    .cms-panel button:disabled{opacity:.45;cursor:default}
    .cms-panel .sep{width:1px;background:rgba(255,255,255,.25);margin:0 2px}
    .cms-status{background:#fff;color:#0d1b3e;border:1px solid #dfe6f3;border-radius:10px;padding:8px 12px;max-width:min(92vw,560px);box-shadow:0 4px 16px rgba(0,0,0,.12)}
    .cms-status.ok{border-color:#9bd3b0;background:#e7f6ec;color:#0f4d29}
    .cms-status.err{border-color:#f3c6c2;background:#fdeceb;color:#7a1414}
    .cms-status.warn{border-color:#ecd9a6;background:#fdf6e3;color:#5b410a}
    [data-cms].cms-aktif{outline:2px dashed #c9a84c;outline-offset:8px;border-radius:4px}
    [data-cms].cms-aktif:focus{outline-style:solid}
    [data-cms].cms-draf::before{content:"DRAF — belum terbit, hanya terlihat di peramban ini";display:block;font:600 12px/1 -apple-system,sans-serif;letter-spacing:.04em;color:#8a5a00;background:#fdf6e3;border:1px solid #ecd9a6;border-radius:6px;padding:7px 10px;margin-bottom:12px}
  `;
  document.head.appendChild(css);

  // ---------- UI ----------
  const bar = document.createElement('div');
  bar.className = 'cms-bar';
  bar.innerHTML = `<div class="cms-status" hidden></div><div class="cms-panel"></div>`;
  document.body.appendChild(bar);
  const panel = bar.querySelector('.cms-panel'), status = bar.querySelector('.cms-status');
  const pesan = (teks, jenis = '') => { status.hidden = !teks; status.className = 'cms-status ' + jenis; status.innerHTML = teks; };

  let aktif = null;          // region yang sedang diedit
  const asli = new Map();    // isi region saat halaman dibuka (untuk "Buang draf")
  regions.forEach(r => asli.set(r.dataset.cms, r.innerHTML));

  const bacaDraf = id => { try { return JSON.parse(localStorage.getItem(kunciDraf(id))); } catch { return null; } };
  const tulisDraf = (id, d) => localStorage.setItem(kunciDraf(id), JSON.stringify(d));
  const hapusDraf = id => localStorage.removeItem(kunciDraf(id));

  // Pasang draf yang tersimpan (hanya untuk admin di peramban ini)
  regions.forEach(r => {
    const d = bacaDraf(r.dataset.cms);
    if (d && typeof d.html === 'string') { r.innerHTML = d.html; r.classList.add('cms-draf'); }
  });

  // Bagian yang sedang tampil: yang punya draf, atau pane yang terlihat
  const regionTampil = () => regions.find(r => r.offsetParent !== null) || regions[0];

  function tombol(label, fn, cls = '', judul = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; if (cls) b.className = cls; if (judul) b.title = judul;
    b.addEventListener('mousedown', e => e.preventDefault()); // jangan hilangkan seleksi teks
    b.addEventListener('click', fn);
    return b;
  }
  const sep = () => Object.assign(document.createElement('span'), { className: 'sep' });
  const cmd = (c, v = null) => () => { document.execCommand(c, false, v); simpanLokal(); };

  function gambarPanel() {
    panel.innerHTML = '';
    if (!token()) {
      panel.append(tombol('🔑 Masuk (token GitHub)', masuk, 'utama'));
      return;
    }
    if (!aktif) {
      const r = regionTampil(), d = bacaDraf(r.dataset.cms);
      if (r.offsetParent === null && r.id) panel.append(tombol(`Buka bagian "${r.dataset.cms}"`, () => { if (typeof window.show === 'function') window.show(r.id); else location.hash = r.id; setTimeout(gambarPanel, 50); }, 'utama'));
      else panel.append(tombol(`✏️ Edit "${r.dataset.cms}"`, () => mulai(r), 'utama'));
      if (d) {
        panel.append(tombol('🚀 Terbitkan draf', () => terbitkan(r)));
        panel.append(tombol('Buang draf', () => buang(r), 'bahaya'));
      }
      panel.append(sep(), tombol('Keluar', keluar, '', 'Hapus token dari peramban ini'));
      return;
    }
    panel.append(
      tombol('B', cmd('bold'), '', 'Tebal'),
      tombol('I', cmd('italic'), '', 'Miring'),
      tombol('H3', cmd('formatBlock', 'h3'), '', 'Subjudul'),
      tombol('¶', cmd('formatBlock', 'p'), '', 'Paragraf biasa'),
      tombol('• Daftar', cmd('insertUnorderedList')),
      tombol('1. Daftar', cmd('insertOrderedList')),
      tombol('🔗', tautan, '', 'Tautan'),
      tombol('↶', cmd('undo'), '', 'Urungkan'),
      sep(),
      tombol('👁 Pratinjau', selesai, '', 'Tutup mode edit; draf tetap tersimpan'),
      tombol('🚀 Terbitkan', () => terbitkan(aktif), 'utama')
    );
  }

  function masuk() {
    const t = prompt('Tempel token GitHub (fine-grained, hanya repo htmlfiles, izin Contents: Read and write).\nToken disimpan di peramban ini saja.');
    if (!t) return;
    localStorage.setItem(KUNCI_TOKEN, t.trim());
    pesan('Token tersimpan di peramban ini.', 'ok');
    gambarPanel();
  }
  function keluar() {
    if (!confirm('Hapus token dari peramban ini? Draf tidak ikut terhapus.')) return;
    localStorage.removeItem(KUNCI_TOKEN);
    pesan('Token dihapus.', 'ok');
    gambarPanel();
  }

  async function mulai(r) {
    aktif = r;
    // Catat versi dasar dari GitHub saat draf pertama kali dimulai (untuk cek bentrok)
    let d = bacaDraf(r.dataset.cms);
    if (!d) {
      pesan('Mengambil versi terbaru dari GitHub…');
      try {
        const { teks } = await ambilFile();
        const bagian = potong(teks, r.dataset.cms);
        d = { html: r.innerHTML, dasar: bagian.isi, mulai: Date.now(), ubah: Date.now() };
        tulisDraf(r.dataset.cms, d);
        pesan('');
      } catch (e) {
        aktif = null; pesan('Gagal mengambil dari GitHub: ' + e.message, 'err'); gambarPanel(); return;
      }
    }
    r.contentEditable = 'true';
    r.classList.add('cms-aktif', 'cms-draf');
    r.addEventListener('input', simpanLokal);
    r.focus();
    pesan('Mode edit. Setiap ketikan langsung tersimpan sebagai draf di peramban ini.', 'warn');
    gambarPanel();
  }

  function simpanLokal() {
    if (!aktif) return;
    const d = bacaDraf(aktif.dataset.cms) || {};
    d.html = bersihkan(aktif.innerHTML); d.ubah = Date.now();
    tulisDraf(aktif.dataset.cms, d);
  }

  function selesai() {
    if (!aktif) return;
    simpanLokal();
    aktif.contentEditable = 'false';
    aktif.removeAttribute('contenteditable');
    aktif.classList.remove('cms-aktif');
    aktif.removeEventListener('input', simpanLokal);
    aktif = null;
    pesan('Pratinjau draf. Belum terbit; hanya terlihat di peramban ini.', 'warn');
    gambarPanel();
  }

  function buang(r) {
    if (!confirm('Buang draf bagian ini? Isinya kembali ke versi yang sedang terbit.')) return;
    hapusDraf(r.dataset.cms);
    r.innerHTML = asli.get(r.dataset.cms);
    r.classList.remove('cms-draf');
    pesan('Draf dibuang.', 'ok');
    gambarPanel();
  }

  function tautan() {
    const url = prompt('Alamat tautan (https://…):');
    if (url) { document.execCommand('createLink', false, url); simpanLokal(); }
  }

  // Rapikan HTML hasil contentEditable
  function bersihkan(html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    t.content.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable'));
    t.content.querySelectorAll('[style]').forEach(e => e.removeAttribute('style'));
    t.content.querySelectorAll('font, span:not([class]):not([id])').forEach(e => e.replaceWith(...e.childNodes));
    t.content.querySelectorAll('b').forEach(e => { const s = document.createElement('strong'); s.append(...e.childNodes); e.replaceWith(s); });
    t.content.querySelectorAll('i').forEach(e => { const s = document.createElement('em'); s.append(...e.childNodes); e.replaceWith(s); });
    return t.innerHTML;
  }

  // ---------- GitHub ----------
  async function gh(url, opt = {}) {
    const res = await fetch(API + url, {
      ...opt,
      headers: { Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.headers || {}) },
      cache: 'no-store'
    });
    if (!res.ok) {
      let m = res.status + ' ' + res.statusText;
      try { const j = await res.json(); if (j.message) m += ': ' + j.message; } catch {}
      const err = new Error(m); err.status = res.status; throw err;
    }
    return res.json();
  }
  const b64keTeks = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));

  async function ambilFile() {
    const ref = await gh(`/repos/${CFG.owner}/${CFG.repo}/git/ref/heads/${CFG.branch}`);
    const commit = ref.object.sha;
    const info = await gh(`/repos/${CFG.owner}/${CFG.repo}/contents/${CFG.path}?ref=${commit}`, { headers: { Accept: 'application/vnd.github.object+json' } });
    const blob = await gh(`/repos/${CFG.owner}/${CFG.repo}/git/blobs/${info.sha}`);
    return { commit, teks: b64keTeks(blob.content) };
  }

  // Cari isi <section ... data-cms="id"> ... </section> pada teks sumber
  function potong(teks, id) {
    const re = new RegExp(`<section\\b[^>]*\\bdata-cms="${id}"[^>]*>`);
    const m = re.exec(teks);
    if (!m) throw new Error(`Bagian data-cms="${id}" tidak ditemukan di ${CFG.path}.`);
    const awal = m.index + m[0].length;
    const akhir = teks.indexOf('</section>', awal);
    if (akhir < 0) throw new Error('Penutup </section> tidak ditemukan.');
    const isi = teks.slice(awal, akhir);
    if (/<section\b/.test(isi)) throw new Error('Ada <section> di dalam bagian ini; berhenti supaya tidak merusak halaman.');
    return { awal, akhir, isi };
  }

  async function terbitkan(r) {
    const id = r.dataset.cms;
    if (aktif) selesai();
    const d = bacaDraf(id);
    if (!d) { pesan('Tidak ada draf untuk diterbitkan.', 'warn'); return; }
    if (!confirm(`Terbitkan draf "${id}"? Perubahan akan menjadi commit di ${CFG.repo}/${CFG.branch} dan tampil publik dalam 1–2 menit.`)) return;

    for (let coba = 1; coba <= 2; coba++) {
      try {
        pesan('Mengambil versi terbaru dari GitHub…');
        const { commit, teks } = await ambilFile();
        const bagian = potong(teks, id);
        const norm = s => s.replace(/\s+/g, ' ').trim();
        if (d.dasar != null && norm(bagian.isi) !== norm(d.dasar)) {
          const lanjut = confirm('Bagian ini sudah berubah di GitHub sejak draf dimulai (mungkin diedit dari laptop).\n\nOK = timpa dengan draf ini.\nBatal = jangan terbitkan; draf tetap tersimpan.');
          if (!lanjut) { pesan('Tidak diterbitkan. Draf tetap tersimpan.', 'warn'); gambarPanel(); return; }
        }
        const baru = teks.slice(0, bagian.awal) + '\n' + d.html.trim() + '\n' + teks.slice(bagian.akhir);
        pesan('Membuat commit…');
        const R = `/repos/${CFG.owner}/${CFG.repo}`;
        const c = await gh(`${R}/git/commits/${commit}`);
        const blob = await gh(`${R}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: baru, encoding: 'utf-8' }) });
        const tree = await gh(`${R}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: c.tree.sha, tree: [{ path: CFG.path, mode: '100644', type: 'blob', sha: blob.sha }] }) });
        const cm = await gh(`${R}/git/commits`, { method: 'POST', body: JSON.stringify({ message: `S3: edit bagian ${id} dari mode edit`, tree: tree.sha, parents: [commit] }) });
        await gh(`${R}/git/refs/heads/${CFG.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: cm.sha, force: false }) });

        hapusDraf(id);
        asli.set(id, d.html);
        r.classList.remove('cms-draf');
        pesan(`Terbit ✓ (commit <code>${cm.sha.slice(0, 7)}</code>). Situs diperbarui dalam 1–2 menit. Di laptop, jalankan <code>git pull</code> sebelum mengedit htmlfiles.`, 'ok');
        gambarPanel();
        return;
      } catch (e) {
        // 422 saat PATCH ref = ada commit lain masuk di tengah jalan; ulangi sekali dari awal
        if (e.status === 422 && coba === 1) continue;
        pesan('Gagal terbit: ' + e.message + '. Draf tetap tersimpan.', 'err');
        gambarPanel();
        return;
      }
    }
  }

  // Halaman berpindah tab lewat klik (.tab), bukan hashchange
  document.addEventListener('click', e => { if (!aktif && e.target.closest('.tab')) setTimeout(gambarPanel, 50); });
  window.addEventListener('hashchange', () => { if (!aktif) gambarPanel(); });
  gambarPanel();
  if (regions.some(r => bacaDraf(r.dataset.cms))) pesan('Ada draf yang belum terbit. Bagian bertanda DRAF hanya terlihat di peramban ini.', 'warn');
})();
