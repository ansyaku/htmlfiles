import os as _os; _os.chdir(_os.path.dirname(_os.path.abspath(__file__))); _os.makedirs('_build', exist_ok=True)
import re, html
s = open('../index.html').read()
pane = re.search(r'<section class="pane" id="kampus">(.*?)</section>', s, re.S).group(1)
rows = re.findall(r'<tr id="krow-(\d+)" data-tier="(\d)">(.*?)</tr>', pane, re.S)
notes = ''.join(re.findall(r'<div class="rknote".*?</ol></div>', pane, re.S))
cara = re.search(r'<blockquote>(.*?)</blockquote>', pane, re.S).group(1)
cara = re.sub(r'\s*Angka kecil di kolom <em>Ref</em>[^<]*', '', cara)
notes = re.sub(r'<a href="#"[^>]*>(.*?)</a>', r'\1', notes)
out = []
for n, tier, h in rows:
    c = re.findall(r'<td>(.*?)</td>', h, re.S)
    c[2] = re.sub(r'\s*<a class="pinlink"[^>]*>📍</a>', '', c[2])
    del c[25]  # Ref
    c[8] = re.sub(r'<br><span class="muted">[^<]*</span>$', '', c[8])  # LPDP: tanpa keterangan negara/kota
    c[5] = c[5] + '<br><span class="kt">' + c[6] + '</span>'; del c[6]  # region + kota
    del c[3]  # Kawasan
    ras = c.pop(7)  # Rasio
    assert 'rasio' in ras, ras
    c[2] = c[2] + ' <span class="rl"><i>C/R :</i> ' + ras + '</span>'
    c[6] = '<div class="akm">' + c[6] + '</div><div class="akm mk">' + c[7] + '</div>'; del c[7]  # LPDP atas, slot hunian bawah
    del c[3]  # Negara (sudah ada baris judul negara di PDF)
    c = [re.sub(r'<br>(?=<span class="(?:idr|muted|cs)">)', ' ', x) for x in c]
    c[2] = c[2].replace('<br>', ' · ', 1)
    ann = c.pop()  # Anotasi
    out.append(f'<tr class="t{tier}">' + ''.join(f'<td>{x}</td>' for x in c) + f'<td class="an">{ann}</td></tr>')
head = ['#','Tier','Universitas &amp; program','Region / kota / suhu (°C)','Akomodasi / Makan per bln','Living cost LPDP/bln / Slot hunian PhD','Tuition PhD/thn','Gaji/stipend S3','Asuransi kesehatan','Biaya asuransi/thn','Transport kota (31–35 th)','Tahun ajaran','Pendaftaran (buka–tutup)','Libur/cuti PhD','KH','Health','Urban','Env','Macro','H+E+U','Anotasi (hunian · pendanaan)']
W = [1.4,2.4,8.2,3.2,3.6,4.4,4.2,5.2,5.0,4.6,3.6,4.4,8.6,8.6,2.4,2.4,2.4,2.4,2.4,20.6]
css = re.search(r':root\{[^}]*\}', s).group(0)
kcss = s[s.index('/* kampus tab */'):s.index('.univfoot{margin-top:10px}')]
doc = f'''<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Target Kampus S3 — A3</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet">
<style>{css}{kcss}
@page{{size:A3 landscape;margin:5mm 6mm}}
*{{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
html,body{{margin:0}} body{{font:6pt/1.15 'DM Sans',sans-serif;color:#0d1b3e;width:408mm}} #pg{{font-size:var(--fs)}}
.hd{{display:flex;align-items:baseline;gap:4mm;border-bottom:1pt solid var(--gold);padding-bottom:.8mm;margin-bottom:1mm}}
h1{{font:600 14pt 'Cormorant Garamond',serif;color:var(--navy);margin:0}} .hd p{{margin:0;color:var(--muted)}}
table{{width:100%;border-collapse:collapse;table-layout:fixed}}
th{{background:var(--navy);color:#fff;font-weight:700;font-size:.97em;padding:.5mm .5mm;text-align:left;vertical-align:bottom;white-space:normal}}
td{{padding:.2mm .5mm;vertical-align:top;border-bottom:.4pt solid #dfe6f3;overflow-wrap:anywhere}}
tr:nth-child(even) td{{background:#f7f9fd}}
td br{{line-height:1}}
.muted{{color:var(--muted);font-size:.92em}}
.tier{{font-size:.9em;padding:0 2px}} .hs,.rasio,.rk{{font-size:.95em;padding:0 1px;border-radius:2px;white-space:normal;font-weight:700}} .rk{{min-width:0}}
.idr{{font-size:.9em;white-space:nowrap}} .cs{{font-size:.85em}}
.kt{{color:var(--muted)}} .an{{font-size:.93em;color:#2a3a63}} .an b{{color:#8a6a1f}}
.ktab td{{font-size:inherit}}
.fee{{font-size:.92em;padding:0 2px;margin-top:.3mm;border-radius:1.5px}}
.ap{{font-size:.95em;color:#34477a;white-space:nowrap;margin-left:.8mm;font-weight:600}}
.rl{{display:inline-flex;align-items:center;gap:.6mm;margin-left:.8mm;white-space:nowrap}} .rl i{{font-style:normal;font-size:.85em;color:var(--muted)}} .rl .rasio{{font-size:1.12em;padding:0 2px;border-radius:2px}}
.temp{{display:inline-flex;gap:.6mm;margin-top:.4mm}} .tc{{min-width:1.95em;height:1.95em;font-size:.88em;padding:0 .15em}} .akm.mk{{margin-top:.4mm;padding-top:.4mm;border-top:.4pt dashed #b9c4da}} .dl{{font-weight:700}}
.ft{{display:grid;grid-template-columns:1.25fr 1fr 1.6fr;gap:2mm;margin-top:1mm;font-size:.95em;line-height:1.22}}
.ft>div{{border:1px solid var(--line);border-radius:3px;padding:1mm 2mm}} .ft p,.ft ol{{margin:.3mm 0}} .ft ol{{padding-left:4mm}} .ft li{{margin:.2mm 0}}
.rknote{{margin:0;padding:0;border:0;background:none;font-size:inherit}}
</style></head><body><div id="pg">
<div class="hd"><h1>Target Kampus S3 · 2 Tier</h1><p>66 kampus · Tier 1 (32) · Tier 2 (34) · ansyaku.github.io/htmlfiles/s3/#kampus · dicetak 6 Des 2026 · <span class="fee fp">P (…)</span> biaya pendaftaran S3 · <span class="fee ff">F</span> gratis · <span class="fee ffq">F?</span> kemungkinan gratis · ✈ jarak jalan ke bandara utama · C/R = (M+A)/LPDP <span class="rasio rg">&lt;80%</span> longgar <span class="rasio ra">80–100%</span> pas-pasan <span class="rasio rr">&gt;100%</span> tekor · <span class="tc tlo">−5</span><span class="tc thi">30</span> suhu min bulan terdingin / maks bulan terpanas (°C)</p></div>
<table><colgroup>{"".join(f'<col style="width:{w}%">' for w in W)}</colgroup><thead><tr>{"".join(f"<th>{x}</th>" for x in head)}</tr></thead>
<tbody>{"".join(out)}</tbody></table>
<div class="ft"><div>{cara}</div>{notes.replace('<div class="rknote"', '<div><div class="rknote"').replace('</ol></div>', '</ol></div></div>')}</div>
</div>
<script>
document.fonts.ready.then(()=>{{const pxmm=96/25.4,H=(297-10)*pxmm-4,el=document.getElementById('pg');let lo=2.5,hi=7;for(let k=0;k<18;k++){{const m=(lo+hi)/2;el.style.setProperty('--fs',m+'pt');if(el.scrollHeight<=H)lo=m;else hi=m;}}el.style.setProperty('--fs',lo+'pt');document.title='fs '+lo.toFixed(2);}});
</script></body></html>'''
open('_build/target-kampus-a3-lengkap.html', 'w').write(doc)
print(len(out), len(W), sum(W))
