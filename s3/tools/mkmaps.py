import os as _os; _os.chdir(_os.path.dirname(_os.path.abspath(__file__))); _os.makedirs('_build', exist_ok=True)
import re, json, html
s = open('../index.html').read()
P = json.loads(re.search(r'const PINS=(\[.*?\]);', s, re.S).group(1))
_M=json.load(open('_build/renum.json'))
for _p in P: _p['id']=_M[str(_p['id'])]
REG = [('us','US &amp; Kanada'),('eu','Eropa <small>selain Inggris, Spanyol, Prancis, Italia (lihat hal. 6)</small>'),('ne','Zoom: sekitar Washington <small>Pittsburgh–Baltimore–New York–Providence</small>'),('asia','Asia'),('aus','Australia &amp; NZ')]
FIL = {'us': lambda p: p['r']=='us', 'eu': lambda p: p['r']=='eu' and p['k'] not in ('Spain','France','Italy'),
       'ne': lambda p: p['r']=='us' and 38.5<p['la']<42.5 and -80.5<p['lo']<-71, 'asia': lambda p: p['r']=='asia', 'aus': lambda p: p['r']=='aus'}
BOX = {r: [p for p in P if FIL[r](p)] for r,_ in REG}
def legend(r):
    items = sorted(BOX[r], key=lambda p:(p['t'],p['id']))
    return ''.join(f'<li><span class="pn t{p["t"]}">{p["id"]}</span>{html.escape(p["n"])} <i>{html.escape(p["c"] or "")}</i></li>' for p in items)
boxes = ''.join(f'<section class="bx" id="bx-{r}"><h2>{t} <small>· {len(BOX[r])} kampus</small></h2><div class="mp" id="m-{r}">{"<div class='inset il'><div class=mp id=m-per></div><b>Perth</b></div>" if r=="aus" else ""}</div><ol class="lg">{legend(r)}</ol></section>' for r,t in REG)
doc = f'''<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Peta Target Kampus — A3</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Archivo+Narrow:wght@400;600;700&display=swap" rel="stylesheet">
<style>
@page{{size:A3 landscape;margin:6mm}}
*{{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
html,body{{margin:0}} body{{width:408mm;height:285mm;font:7pt/1.2 'Archivo Narrow',sans-serif;color:#0d1b3e;overflow:hidden}}
.hd{{display:flex;align-items:baseline;gap:4mm;border-bottom:1pt solid #c9a84c;padding-bottom:.8mm;margin-bottom:2mm;height:9mm}}
.hd h1{{font:600 15pt 'Cormorant Garamond',serif;color:#0f1f4b;margin:0}} .hd p{{margin:0;color:#5a6f99}}
.key{{margin-left:auto;display:flex;gap:3mm;align-items:center}}
.grid{{display:grid;gap:3mm;grid-template-columns:repeat(40,1fr);grid-template-rows:154mm 116mm}}
#bx-us{{grid-column:1/23}} #bx-eu{{grid-column:23/41}} #bx-ne{{grid-column:1/12}} #bx-asia{{grid-column:12/26}} #bx-aus{{grid-column:26/41}}
.bx{{display:flex;flex-direction:column;min-height:0;border:1px solid #dfe6f3;border-radius:2mm;padding:1.2mm 1.5mm;background:#fff}}
.bx h2{{margin:0 0 1mm;font:600 11pt 'Cormorant Garamond',serif;color:#1a3a8c}} .bx h2 small{{font:6.5pt 'Archivo Narrow';color:#5a6f99}}
.mp{{flex:1;min-height:0;position:relative;border-radius:1.2mm;background:#eef2f7}}
.lg{{list-style:none;margin:1.2mm 0 0;padding:0;columns:4;column-gap:3mm;font-size:6.6pt}}
#bx-eu .lg{{columns:4}} #bx-ne .lg{{columns:2}} #bx-eu .lg{{columns:3}} #bx-asia .lg{{columns:3}} #bx-aus .lg{{columns:3}}
.lg li{{break-inside:avoid;margin:0 0 .5mm}} .lg i{{color:#7a8bb0;font-style:normal}}
.pn{{display:inline-block;white-space:nowrap;min-width:4mm;padding:0 .8mm;margin-right:1mm;border-radius:2mm;color:#fff;font-weight:700;text-align:center;font-size:6.2pt}}
.pn.t1,.pin.t1{{background:#b8892a}} .pn.t2,.pin.t2{{background:#1a3a8c}} .pn.t3,.pin.t3{{background:#7a8bb0}}
.pin{{width:17px;height:17px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font:700 8.5px/1 'Archivo Narrow',sans-serif;border:1.5px solid #fff;box-shadow:0 0 2px rgba(0,0,0,.5)}}
.dot{{width:5px;height:5px;border-radius:50%;background:#0d1b3e;border:1px solid #fff}}
.inset{{position:absolute;right:2mm;bottom:2mm;width:46mm;height:34mm;z-index:500;border:1px solid #0f1f4b;border-radius:1mm;background:#fff;padding:.6mm}}
.inset.il{{right:2mm;left:auto;top:2mm;bottom:auto;width:34mm;height:26mm}} .inset .mp{{position:absolute;inset:.6mm .6mm 3.4mm .6mm}} .inset b{{position:absolute;left:1mm;bottom:.4mm;font-size:6pt}}
.leaflet-control-attribution{{font-size:5pt!important;padding:0 2px!important}}
.pin.t2{{border-radius:2px!important}} .pn.t2{{border-radius:.3mm!important}}</style></head><body>
<div class="hd"><h1>Peta Target Kampus S3</h1><p>Angka pin = nomor urut per tier di tabel (hal. 1–4) · pin yang berdekatan digeser, garis menunjuk lokasi asli</p>
<div class="key"><span class="pn t1">Tier 1</span><span class="pn t2">Tier 2</span></div></div>
<div class="grid">{boxes}</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const BOX={json.dumps(BOX,ensure_ascii=False)};const PINS=BOX.us;
let pending=0;
function mk(el,items,pad,esri){{
  const map=L.map(el,{{zoomControl:false,attributionControl:true,zoomSnap:0.05,fadeAnimation:false,zoomAnimation:false,inertia:false}});
  const tl=(esri?L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{{z}}/{{y}}/{{x}}',{{maxZoom:18,attribution:'Tiles © Esri — Esri, HERE, Garmin, USGS, NGA'}}):L.tileLayer('https://tile.openstreetmap.org/{{z}}/{{x}}/{{y}}.png',{{maxZoom:18,attribution:'© OpenStreetMap'}})).addTo(map);
  pending++;tl.on('load',()=>{{pending--;}});
  map.fitBounds(L.latLngBounds(items.map(p=>[p.la,p.lo])),{{padding:pad||[22,22]}});
  // geser pin yang bertumpuk
  const D=19,pts=items.map(p=>map.latLngToContainerPoint([p.la,p.lo]));const q=pts.map(p=>p.clone());
  for(let it=0;it<400;it++){{for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){{let dx=q[j].x-q[i].x,dy=q[j].y-q[i].y,d=Math.hypot(dx,dy);if(d<D){{if(d<.01){{dx=Math.cos(i+j);dy=Math.sin(i+j);d=1;}}const m=(D-d)/2;q[i].x-=dx/d*m;q[i].y-=dy/d*m;q[j].x+=dx/d*m;q[j].y+=dy/d*m;}}}}
    for(let i=0;i<q.length;i++){{q[i].x+=(pts[i].x-q[i].x)*.01;q[i].y+=(pts[i].y-q[i].y)*.01;}}}}
  items.forEach((p,i)=>{{const moved=q[i].distanceTo(pts[i])>3;const ll=map.containerPointToLatLng(q[i]);
    if(moved){{L.polyline([[p.la,p.lo],ll],{{color:'#0d1b3e',weight:1,opacity:.8}}).addTo(map);L.marker([p.la,p.lo],{{icon:L.divIcon({{className:'',html:'<div class=dot></div>',iconSize:[5,5],iconAnchor:[2.5,2.5]}})}}).addTo(map);}}
    L.marker(ll,{{zIndexOffset:(4-p.t)*100,icon:L.divIcon({{className:'',html:'<div class="pin t'+p.t+'">'+p.id+'</div>',iconSize:[17,17],iconAnchor:[8.5,8.5]}})}}).addTo(map);}});
}}
document.fonts.ready.then(()=>{{
  ['us','eu','ne','asia','aus'].forEach(r=>{{let it=BOX[r];if(r==='aus')it=it.filter(p=>p.lo>125);mk(document.getElementById('m-'+r),it,[24,24],r==='asia');}});
  const pe=BOX.aus.filter(p=>p.lo<125);const m2=L.map('m-per',{{zoomControl:false,attributionControl:false,fadeAnimation:false,zoomAnimation:false}}).setView([pe[0].la,pe[0].lo],4);
  const t2=L.tileLayer('https://tile.openstreetmap.org/{{z}}/{{x}}/{{y}}.png').addTo(m2);pending++;t2.on('load',()=>pending--);
  pe.forEach(p=>L.marker([p.la,p.lo],{{icon:L.divIcon({{className:'',html:'<div class="pin t'+p.t+'">'+p.id+'</div>',iconSize:[17,17],iconAnchor:[8.5,8.5]}})}}).addTo(m2));
}});
</script></body></html>'''
open('_build/maps.html','w').write(doc); print(len(P))
