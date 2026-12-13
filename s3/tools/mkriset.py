"""PDF A4 landscape tab Riset Desain: Mirip Fajgelbaum (semua) + Disertasi PhD (filter Optimasi struktur & Market design terapan).
Output: _build/riset.html (lalu dicetak Chrome oleh build.py)."""
import re, os, collections
os.chdir(os.path.dirname(os.path.abspath(__file__)))
s = open('../index.html').read()
d = re.search(r'<section class="pane" id="desain">(.*?)</section>', s, re.S).group(1)
DIS_KAT = {'S': 'Optimasi struktur (harga given)', 'T': 'Market design terapan'}   # ubah di sini kalau mau kategori lain (K, M)

def rows(sid):
    p = re.search(rf'<div class="subpane" data-group="ds" id="{sid}">(.*?)</div>\s*(?=<div class="subpane"|$)', d, re.S).group(1)
    tb = re.search(r'<tbody>(.*?)</tbody>', p, re.S).group(1)
    return [(re.search(r'data-kat="([^"]*)"', a).group(1), re.findall(r'<td>(.*?)</td>', h, re.S)) for a, h in re.findall(r'<tr([^>]*)>(.*?)</tr>', tb, re.S)]

def link(x):  # judul tetap bisa diklik di PDF
    return re.sub(r' target="_blank" rel="noopener"', '', x)

# --- Mirip Fajgelbaum: #, Judul, Penulis, Jurnal, Tahun, Status, Kategori, Anotasi
fg = rows('ds2')
FGK = [('S', 'Optimasi struktur'), ('H', 'Instrumen harga/transfer'), ('TE', 'Market design &amp; evaluasi')]
fh = []
n = 0
for k, lab in FGK:
    rr = [c for kk, c in fg if kk in k]
    if not rr: continue
    fh.append(f'<tr class="grp"><td colspan="6">{lab} · {len(rr)}</td></tr>')
    for c in rr:
        n += 1
        wp = '' if 'Q1' in c[5] else ' <span class="wp">WP</span>'
        fh.append(f'<tr><td class="no">{n}</td><td class="tt">{link(c[1])}{wp}</td><td>{c[2]}</td><td><i>{c[3]}</i></td><td class="yr">{c[4]}</td><td class="an">{c[7]}</td></tr>')
def univ(x):  # nama kampus tebal, departemen (dalam kurung) kecil
    m_ = re.match(r'(.*?)\s*\((.*)\)\s*$', x, re.S)
    return f'{m_.group(1)}<br><span class="mu">{m_.group(2)}</span>' if m_ else x
# --- Disertasi: #, Nama, Universitas, Tahun, Advisor, Judul, Kategori, Jenis rancangan, Anotasi
ds = rows('ds0')
dh = []; m = 0; cnt = collections.Counter()
for k, lab in DIS_KAT.items():
    rr = sorted([c for kk, c in ds if kk == k], key=lambda c: (c[2], c[3]))
    cnt[k] = len(rr)
    dh.append(f'<tr class="grp"><td colspan="7">{lab} · {len(rr)}</td></tr>')
    for c in rr:
        m += 1
        dh.append(f'<tr><td class="no">{m}</td><td><b>{c[1]}</b><br><span class="mu">{c[4]}</span></td><td>{univ(c[2])}</td><td class="yr">{c[3]}</td><td class="tt">{link(c[5])}</td><td>{c[7]}</td><td class="an">{c[8]}</td></tr>')

doc = f'''<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Riset Desain</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Archivo+Narrow:wght@400;600;700&display=swap" rel="stylesheet">
<style>
@page{{size:A4 landscape;margin:8mm 9mm 9mm}}
body{{font:7.6pt/1.22 'Archivo Narrow',sans-serif;color:#1c2333;margin:0}}
h1{{font:600 19pt 'Cormorant Garamond',serif;color:#14213d;margin:0 0 1mm}}
h2{{font:600 14pt 'Cormorant Garamond',serif;color:#14213d;margin:0 0 1mm;border-bottom:.4mm solid #c9a227}}
.sub{{color:#5a6f99;font-size:7.4pt;margin:0 0 2.5mm}}
table{{width:100%;border-collapse:collapse;table-layout:fixed}}
thead th{{background:#14213d;color:#fff;text-align:left;font-weight:600;padding:1mm 1.2mm}}
td{{padding:.9mm 1.2mm;vertical-align:top;border-bottom:.2mm solid #dfe4ee;overflow-wrap:anywhere}}
tr{{break-inside:avoid}} thead{{display:table-header-group}}
tr.grp td{{background:#e9edf6;color:#14213d;font-weight:700;padding:.9mm 1.2mm;break-after:avoid}}
.no{{color:#8a94a8;text-align:right}} .yr{{text-align:center}} .tt a{{color:#14213d;font-weight:600;text-decoration:none}}
.an{{color:#38405a}} .mu{{color:#6c7a96;font-size:.92em}} .wp{{background:#fff3cd;color:#7a5b00;border-radius:1px;padding:0 2px;font-size:.85em}}
.pb{{break-before:page}}
</style></head><body>
<h1>Riset Desain · Mirip Fajgelbaum ({n})</h1>
<p class="sub">Artikel Q1 (+ working paper bertanda WP) yang mirip Fajgelbaum &amp; Schaal (Econometrica 2020, optimasi jaringan) dan Fajgelbaum &amp; Gaubert (QJE 2020, optimasi transfer/pajak). Sumber: tab Riset Desain, ansyaku.github.io/htmlfiles/s3 · judul bisa diklik.</p>
<table><colgroup><col style="width:3%"><col style="width:27%"><col style="width:15%"><col style="width:11%"><col style="width:4.5%"><col style="width:39.5%"></colgroup>
<thead><tr><th>#</th><th>Judul</th><th>Penulis</th><th>Jurnal</th><th>Tahun</th><th>Anotasi</th></tr></thead><tbody>{''.join(fh)}</tbody></table>
<h2 class="pb">Disertasi PhD · {' &amp; '.join(DIS_KAT.values())} ({m} dari 100)</h2>
<p class="sub">Disertasi di 66 kampus target yang produk akhirnya rancangan; disaring ke kategori {', '.join(f"{v} ({cnt[k]})" for k, v in DIS_KAT.items())}. Diurutkan per universitas. Advisor bertanda * belum dicek ke sumber.</p>
<table><colgroup><col style="width:3%"><col style="width:13%"><col style="width:12%"><col style="width:4.5%"><col style="width:23%"><col style="width:13.5%"><col style="width:31%"></colgroup>
<thead><tr><th>#</th><th>Nama · advisor</th><th>Universitas</th><th>Tahun</th><th>Judul</th><th>Jenis rancangan</th><th>Anotasi</th></tr></thead><tbody>{''.join(dh)}</tbody></table>
</body></html>'''
os.makedirs('_build', exist_ok=True)
open('_build/riset.html', 'w').write(doc)
print('fajgelbaum', n, '· disertasi', m, dict(cnt))
