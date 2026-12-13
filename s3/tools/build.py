#!/usr/bin/env python3
"""Bangun ulang semua PDF dari s3/index.html (sumber data tunggal).

Pemakaian (dari folder mana saja):
  python3 s3/tools/build.py kampus    # Target-Kampus-S3-A3-tabel-peta.pdf (tabel 4 hal. + 2 peta, A3)
  python3 s3/tools/build.py fakta     # Fakta-Negara-S3-A3.pdf (A3, nomor halaman di daftar isi dihitung 2 putaran)
  python3 s3/tools/build.py riset     # Riset-Desain-S3-A4.pdf (A4 landscape: Mirip Fajgelbaum + disertasi S & T)
  python3 s3/tools/build.py all       # semuanya
  tambah --no-copy agar hasil tidak disalin ke s3/ dan ~/Downloads

Butuh: Google Chrome, poppler (pdfunite, pdfinfo, pdftotext, pdftoppm: `brew install poppler`).
File antara ada di s3/tools/_build/ (aman dihapus).

Peta isi:
  mkprint3.py  → baris tabel kampus dari index.html (kolom mana yang dibuang/digabung untuk PDF)
  mkfinal.py   → lebar kolom (W=[...]), font Archivo Narrow
  mksplit.py   → pecah per tier & kawasan, kelompok per negara, nomor ulang per tier (_build/renum.json)
  mkmaps.py / mkmap3.py → dua halaman peta (Leaflet + OSM), nomor pin ikut renum.json
  mkfakta.py   → Fakta Negara; urutan negara = ORD, pemisah halaman = <div class="cols pb">…
  mkfakta_names.py → nama negara (urutan sama dengan ORD) untuk fpages.py
  fpages.py    → cari halaman tiap negara di PDF untuk daftar isi
  mkriset.py   → Riset Desain; kategori disertasi = DIS_KAT
  airports.py  → hitung jarak jalan kampus→bandara (OSRM); `--apply` menulis label ✈ ke index.html
  tanya_ai.py  → kirim satu prompt ke Codex dan Gemini sekaligus
"""
import os, subprocess, sys, shutil, time
T = os.path.dirname(os.path.abspath(__file__)); S3 = os.path.dirname(T); B = os.path.join(T, '_build')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
COPY = '--no-copy' not in sys.argv

def py(script): subprocess.run([sys.executable, os.path.join(T, script)], check=True, cwd=T)
def pdf(name, budget=30000):
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-pdf-header-footer', f'--virtual-time-budget={budget}',
                    '--run-all-compositor-stages-before-draw', f'--print-to-pdf={B}/{name}.pdf', f'file://{B}/{name}.html'],
                   check=True, capture_output=True)
    return f'{B}/{name}.pdf'
def pages(p): return subprocess.run(['pdfinfo', p], capture_output=True, text=True).stdout.split('Pages:')[1].split()[0]
def publish(src, name):
    print(f'  → {name}: {pages(src)} hal.')
    if COPY:
        for d in (S3, os.path.expanduser('~/Downloads')): shutil.copy(src, os.path.join(d, name))

def kampus():
    print('kampus: tabel…'); py('mkfinal.py'); py('mksplit.py'); tab = pdf('final6')
    print('kampus: peta…'); py('mkmaps.py'); py('mkmap3.py'); m1 = pdf('maps', 40000); m2 = pdf('map3', 40000)
    out = f'{B}/combined.pdf'; subprocess.run(['pdfunite', tab, m1, m2, out], check=True)
    publish(out, 'Target-Kampus-S3-A3-tabel-peta.pdf')

def fakta():
    print('fakta: 2 putaran (isi nomor halaman daftar isi)…')
    p = f'{B}/fakta_pages.json'
    if os.path.exists(p): os.remove(p)
    for _ in range(2): py('mkfakta.py'); pdf('fakta', 20000); py('fpages.py')
    publish(f'{B}/fakta.pdf', 'Fakta-Negara-S3-A3.pdf')

def riset():
    print('riset…'); py('mkriset.py'); publish(pdf('riset', 15000), 'Riset-Desain-S3-A4.pdf')

if __name__ == '__main__':
    os.makedirs(B, exist_ok=True)
    what = [a for a in sys.argv[1:] if not a.startswith('--')] or ['all']
    for w in (['kampus', 'fakta', 'riset'] if 'all' in what else what):
        {'kampus': kampus, 'fakta': fakta, 'riset': riset}[w]()
