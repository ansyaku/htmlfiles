import os as _os; _os.chdir(_os.path.dirname(_os.path.abspath(__file__))); _os.makedirs('_build', exist_ok=True)
import re,html
s=open('../index.html').read()
sec=re.search(r'<section class="pane" id="faktanegara">(.*?)</section>',s,re.S).group(1)
css=re.search(r':root\{[^}]*\}',s).group(0)
kcss=re.search(r'\.fnnav\{.*?(?=\n\.fee\{)',s,re.S).group(0)
tcss=re.search(r'\.tier\{[^}]*\}\s*\.tier\.t1\{[^}]*\}\.tier\.t2\{[^}]*\}',s).group(0)
intro=re.findall(r'<p>(.*?)</p>',sec,re.S)[:2]
intro=[re.sub(r'<a href="#"[^>]*>(.*?)</a>',r'\1',p) for p in intro]
blocks=re.split(r'(?=<h3 id="fn-)',sec)[1:]
ORD=['amerikaserikat','prancis','belgia','swiss','australia','inggrisuk','hongkong','spanyol','italia','jerman','belanda','swedia','denmark','austria','kanada','selandiabaru','jepang','koreaselatan']
def key(b):
    k=re.search(r'<h3 id="fn-[^"]*">(.*?)<small',b,re.S).group(1); k=re.sub(r'[^a-z]','',re.sub('<[^>]+>','',k).lower())
    return ORD.index(k)
blocks=sorted(blocks,key=key)
out=[]
for k,b in enumerate(blocks,1):
    h3=re.search(r'<h3[^>]*>(.*?)</h3>',b,re.S).group(1)
    ul=re.search(r'<ul class="fnlist">.*?</ul>',b,re.S).group(0)
    rows=re.findall(r'<tr><td>(.*?)</td><td>(.*?)</td><td>(.*?)</td><td>(.*?)</td></tr>',b,re.S)
    cities=''
    for c1,c2,c3,c4 in rows:
        c1=c1.replace('<br><span class="muted">',' · <span class="muted">',1)
        hl='' if 'class=muted' in c4 or 'class="muted"' in c4 else f'<div class="hh"><b class="hk">Kesehatan:</b> {c4}</div>'
        cities+=f'<div class="city"><div class="ch">{c1} {c2}</div><div>{c3}</div>{hl}</div>'
    h3=h3.replace('<small class="muted">','<small>')
    out.append(f'<div class="ctry"><div class="hb"><h3><span class="cn">{k}</span>{h3}</h3>{ul}</div><div class="cities"><div class="cl">Hunian &amp; kesehatan per kota</div>{cities}</div></div>')
names=[re.sub(r'<[^>]+>','',re.search(r'<h3[^>]*>(.*?)<small',b,re.S).group(1)).strip() for b in blocks]
PG=__import__('json').load(open('_build/fakta_pages.json')) if __import__('os').path.exists('_build/fakta_pages.json') else {}
TOC=' '.join(f'<span class="ti"><span class="cn sm">{k}</span>{n}'+(f' <i>hal. {PG[str(k)]}</i>' if str(k) in PG else '')+'</span>' for k,n in enumerate(names,1))
doc=f'''<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Fakta Negara — A3</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Archivo+Narrow:wght@400;600;700&display=swap" rel="stylesheet">
<style>{css}{tcss}{kcss}
@page{{size:A3 landscape;margin:6mm 7mm}}
*{{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
html,body{{margin:0}} body{{font:7.4pt/1.28 'Archivo Narrow',sans-serif;color:#0d1b3e}}
.hd{{display:flex;align-items:baseline;gap:4mm;border-bottom:1pt solid var(--gold);padding-bottom:.8mm;margin-bottom:1.5mm}}
h1{{font:600 15pt 'Cormorant Garamond',serif;color:var(--navy);margin:0}} .hd p{{margin:0;color:var(--muted)}}
.intro{{column-count:2;column-gap:6mm;margin-bottom:2mm;color:#2a3a63}} .intro p{{margin:0 0 1mm}}
.toc{{display:flex;flex-wrap:wrap;gap:1mm 3.5mm;margin:0 0 2mm;padding:1.2mm 2mm;background:#f2f5fb;border-radius:1.5mm;font-weight:700;font-size:8pt;color:var(--navy)}} .ti{{display:inline-flex;align-items:center;gap:1mm}} .ti i{{font-weight:400;font-style:normal;color:var(--muted)}} .cn.sm{{width:4.6mm;height:4.6mm;font-size:7.5pt}}
.tight{{font-size:96%}} .tight .city{{font-size:6.75pt}}
.hb{{break-inside:avoid;page-break-inside:avoid}} .tight .hb{{break-inside:auto;page-break-inside:auto}}
.pb{{break-before:page;page-break-before:always}}
.cols{{column-count:3;column-gap:6mm;column-rule:.4pt solid #dfe6f3}}
.ctry h3{{display:flex;align-items:center;gap:2mm;font:700 12.5pt/1.1 'Archivo Narrow',sans-serif;letter-spacing:.2pt;text-transform:uppercase;color:#fff;background:var(--navy);margin:2.2mm 0 1mm;padding:1mm 2mm 1mm 1mm;border-radius:1.5mm;break-after:avoid;border-left:2.2mm solid #c9a84c}}
.ctry h3 small{{font:600 7.6pt 'Archivo Narrow';text-transform:none;color:#e9d9a8;letter-spacing:0}}
.cn{{display:inline-flex;align-items:center;justify-content:center;width:7mm;height:7mm;border-radius:50%;background:#c9a84c;color:var(--navy);font:700 11pt 'Archivo Narrow';flex:none}}
.fnlist{{padding-left:3.5mm;margin:.5mm 0 1mm}} .fnlist li{{margin:.6mm 0;line-height:1.28;break-inside:avoid}}
.ftag{{font-size:6.3pt;padding:0 1.2mm}} .fsrc{{font-size:6.2pt}} .fsrc a{{text-decoration:none}}
.cl{{font-weight:700;color:var(--navy);margin:1mm 0 .4mm;font-size:7.6pt;break-after:avoid}}
.city{{border-left:1.2pt solid #c9d3e6;padding:.2mm 0 .2mm 1.6mm;margin:0 0 1.1mm;break-inside:avoid;font-size:7pt}}
.ch{{margin-bottom:.3mm}} .hl{{font-size:6.3pt;padding:0 1.1mm}} .tier{{font-size:6pt;padding:0 1.2mm}} .hh{{margin-top:.3mm;color:#1d4d33}}
a{{color:inherit}}
</style></head><body>
<div class="hd"><h1>Fakta Negara · Kekurangan &amp; Kejutan Hidup bagi Mahasiswa PhD</h1><p>18 negara/wilayah · 62 kota · ansyaku.github.io/htmlfiles/s3/#faktanegara · dicetak 6 Des 2026</p></div>
<div class="intro">{"".join(f"<p>{p}</p>" for p in intro)}</div>
<div class="toc">{TOC}</div>
<div class="cols">{out[0]}</div>
<div class="cols pb">{"".join(out[1:4])}</div>
<div class="cols pb">{"".join(out[4:7])}</div>
<div class="cols pb">{"".join(out[7:11])}</div>
<div class="cols pb">{"".join(out[11:15])}</div>
<div class="cols pb">{"".join(out[15:])}</div>
</body></html>'''
open('_build/fakta.html','w').write(doc); print(len(out))
