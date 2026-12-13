import os as _os; _os.chdir(_os.path.dirname(_os.path.abspath(__file__))); _os.makedirs('_build', exist_ok=True)
import re, json, html
s = open('../index.html').read()
ALL = json.loads(re.search(r'const PINS=(\[.*?\]);', s, re.S).group(1))
_M=json.load(open('_build/renum.json'))
for _p in ALL: _p['id']=_M[str(_p['id'])]
SFI = [p for p in ALL if p['k'] in ('Spain','France','Italy')]
UK = [p for p in ALL if p['k']=='United Kingdom']
NM = {'United Kingdom':'Inggris','France':'Prancis','Spain':'Spanyol','Italy':'Italia'}
def grp(k):
    it = sorted([p for p in ALL if p['k']==k], key=lambda p:(p['t'],p['id']))
    return f'<h3>{NM[k]} <small>{len(it)} kampus</small></h3><ol class="lg">' + ''.join(f'<li><span class="pn t{p["t"]}">{p["id"]}</span><b>{html.escape(p["n"])}</b><i>{html.escape(p["c"])}</i></li>' for p in it) + '</ol>'
PAR = sorted([p for p in SFI if 48.5 < p['la'] < 49.2], key=lambda p:(p['t'],p['id']))
parleg = '<ol class="lg sm">' + ''.join(f'<li><span class="pn t{p["t"]}">{p["id"]}</span><b>{html.escape(p["n"])}</b><i>{html.escape(p["c"])}</i></li>' for p in PAR) + '</ol>'
leg = f'<div class="legend two"><div>{grp("France")}</div><div>{grp("Italy")}</div></div><div class="legend"><div>{grp("United Kingdom")}</div></div><div class="legend"><div>{grp("Spain")}</div></div>'
doc = f'''<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Peta Inggris–Spanyol–Prancis–Italia — A3</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Archivo+Narrow:wght@400;600;700&display=swap" rel="stylesheet">
<style>
@page{{size:A3 landscape;margin:6mm}}
*{{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
html,body{{margin:0}} body{{width:408mm;height:285mm;font:8.6pt/1.25 'Archivo Narrow',sans-serif;color:#0d1b3e;overflow:hidden}}
.hd{{display:flex;align-items:baseline;gap:4mm;border-bottom:1pt solid #c9a84c;padding-bottom:.8mm;margin-bottom:2mm;height:9mm}}
.hd h1{{font:600 15pt 'Cormorant Garamond',serif;color:#0f1f4b;margin:0}} .hd p{{margin:0;color:#5a6f99}} .key{{margin-left:auto;display:flex;gap:3mm}}
.top{{display:grid;grid-template-columns:1fr 104mm 86mm;gap:3mm;height:226mm}} .col{{display:grid;grid-template-rows:1.35fr 1fr;gap:3mm;min-height:0}}
.bot{{height:45mm;margin-top:3mm;display:grid;grid-template-columns:1fr 104mm 86mm;gap:3mm}}
.bx{{border:1px solid #dfe6f3;border-radius:2mm;padding:1.2mm 1.5mm;display:flex;flex-direction:column;min-height:0}}
.bx h2{{margin:0 0 1mm;font:600 12pt 'Cormorant Garamond',serif;color:#1a3a8c}} .bx h2 small{{font:7pt 'Archivo Narrow';color:#5a6f99}}
.mp{{flex:1;min-height:0;border-radius:1.2mm;background:#eef2f7}}
.legend{{display:grid;grid-template-columns:1fr;gap:5mm;border:1px solid #dfe6f3;border-radius:2mm;padding:1.5mm 3mm}}
.lg.sm{{margin:1.2mm 0 0;font-size:8pt}} .legend.two{{grid-template-columns:1fr 1fr;gap:8mm}} .legend h3{{margin:.6mm 0 .8mm;font-size:9pt;color:#0f1f4b}} .legend h3 small{{color:#5a6f99;font-weight:400}}
.lg{{list-style:none;margin:0 0 1mm;padding:0}} .lg li{{display:flex;gap:1.5mm;align-items:baseline;margin:0 0 .3mm}} .lg b{{white-space:nowrap}} .lg i{{text-align:right}} .lg i{{color:#7a8bb0;font-style:normal;margin-left:auto;overflow:hidden;text-overflow:ellipsis}}
.pn{{display:inline-block;white-space:nowrap;min-width:5mm;padding:0 1mm;border-radius:2.5mm;color:#fff;font-weight:700;text-align:center;font-size:7.8pt}}
.pn.t1,.pin.t1{{background:#b8892a}} .pn.t2,.pin.t2{{background:#1a3a8c}} .pn.t3,.pin.t3{{background:#7a8bb0}}
.pin{{width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font:700 11px/1 'Archivo Narrow',sans-serif;border:2px solid #fff;box-shadow:0 0 3px rgba(0,0,0,.5)}}
.dot{{width:6px;height:6px;border-radius:50%;background:#0d1b3e;border:1px solid #fff}}
.leaflet-control-attribution{{font-size:6pt!important}}
.pin.t2{{border-radius:2px!important}} .pn.t2{{border-radius:.3mm!important}}</style></head><body>
<div class="hd"><h1>Peta Target Kampus · Inggris, Spanyol, Prancis, Italia</h1><p>{len(SFI)+len(UK)} kampus · angka pin = nomor urut per tier di tabel (hal. 1–4)</p><div class="key"><span class="pn t1">Tier 1</span><span class="pn t2">Tier 2</span></div></div>
<div class="top"><div class="bx"><h2>Spanyol · Prancis · Italia <small>· {len(SFI)} kampus · dari Madrid ke timur</small></h2><div class="mp" id="m-main"></div></div>
<div class="bx"><h2>Inggris <small>· {len(UK)} kampus</small></h2><div class="mp" id="m-uk"></div></div>
<div class="col"><div class="bx"><h2>Paris &amp; Île-de-France</h2><div class="mp" id="m-paris"></div>{parleg}</div>
<div class="bx"><h2>Barcelona</h2><div class="mp" id="m-bcn"></div></div></div></div>
<div class="bot">{leg}</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const SFI={json.dumps(SFI,ensure_ascii=False)},UK={json.dumps(UK,ensure_ascii=False)};
const pinIcon=p=>L.divIcon({{className:'',html:'<div class="pin t'+p.t+'">'+p.id+'</div>',iconSize:[22,22],iconAnchor:[11,11]}});
function mk(id,items,bounds,pad){{
  const map=L.map(id,{{zoomControl:false,zoomSnap:0.05,fadeAnimation:false,zoomAnimation:false}});
  L.tileLayer('https://tile.openstreetmap.org/{{z}}/{{x}}/{{y}}.png',{{maxZoom:18,attribution:'© OpenStreetMap'}}).addTo(map);
  map.fitBounds(bounds,{{padding:pad}});
  const D=25,pts=items.map(p=>map.latLngToContainerPoint([p.la,p.lo])),q=pts.map(p=>p.clone());
  for(let it=0;it<400;it++){{for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){{let dx=q[j].x-q[i].x,dy=q[j].y-q[i].y,d=Math.hypot(dx,dy);if(d<D){{if(d<.01){{dx=Math.cos(i+j);dy=Math.sin(i+j);d=1;}}const m=(D-d)/2;q[i].x-=dx/d*m;q[i].y-=dy/d*m;q[j].x+=dx/d*m;q[j].y+=dy/d*m;}}}}
    for(let i=0;i<q.length;i++){{q[i].x+=(pts[i].x-q[i].x)*.01;q[i].y+=(pts[i].y-q[i].y)*.01;}}}}
  items.forEach((p,i)=>{{const ll=map.containerPointToLatLng(q[i]);if(q[i].distanceTo(pts[i])>3){{L.polyline([[p.la,p.lo],ll],{{color:'#0d1b3e',weight:1.2}}).addTo(map);L.marker([p.la,p.lo],{{icon:L.divIcon({{className:'',html:'<div class=dot></div>',iconSize:[6,6],iconAnchor:[3,3]}})}}).addTo(map);}}
    L.marker(ll,{{icon:pinIcon(p),zIndexOffset:(4-p.t)*100}}).addTo(map);}});
}}
document.fonts.ready.then(()=>{{
  mk('m-main',SFI,[[36.6,-3.9],[51.1,16.4]],[2,2]);
  mk('m-uk',UK,L.latLngBounds(UK.map(p=>[p.la,p.lo])),[24,24]);
  const par=SFI.filter(p=>p.la>48.5&&p.la<49.2);mk('m-paris',par,L.latLngBounds(par.map(p=>[p.la,p.lo])),[22,22]);
  const bcn=SFI.filter(p=>p.k==='Spain');mk('m-bcn',bcn,L.latLngBounds(bcn.map(p=>[p.la,p.lo])).pad(0.5),[16,16]);
}});
</script></body></html>'''
open('_build/map3.html','w').write(doc); print(len(SFI), len(UK))
