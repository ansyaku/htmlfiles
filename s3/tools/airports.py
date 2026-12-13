import os as _os; _os.chdir(_os.path.dirname(_os.path.abspath(__file__))); _os.makedirs('_build', exist_ok=True)
import re,json,math,urllib.request,time
s=open('../index.html').read()
P={p['id']:p for p in json.loads(re.search(r'const PINS=(\[.*?\]);',s,re.S).group(1))}
A={'LAX':(33.9416,-118.4085),'SFO':(37.6213,-122.3790),'JFK':(40.6413,-73.7781),'LHR':(51.4700,-0.4543),
'BER':(52.3667,13.5033),'MUC':(48.3538,11.7861),'FRA':(50.0379,8.5622),'CDG':(49.0097,2.5479),'BRU':(50.9010,4.4856),
'ARN':(59.6519,17.9186),'BNE':(-27.3842,153.1175),'SYD':(-33.9399,151.1753),'MEL':(-37.6690,144.8410),'PER':(-31.9385,115.9672),
'YVR':(49.1967,-123.1815),'YYZ':(43.6777,-79.6248),'YUL':(45.4706,-73.7408),'ZRH':(47.4582,8.5555),'MXP':(45.6306,8.7281),'FCO':(41.8003,12.2389),
'BCN':(41.2974,2.0833),'MAD':(40.4983,-3.5676),'CPH':(55.6180,12.6508),'AMS':(52.3105,4.7683),'VIE':(48.1103,16.5697),'AKL':(-37.0082,174.7850),
'HND':(35.5494,139.7798),'KIX':(34.4320,135.2304),'ICN':(37.4602,126.4407),'HKG':(22.3080,113.9185)}
C={'United States':['LAX','SFO','JFK'],'United Kingdom':['LHR'],'Germany':['BER','MUC','FRA'],'France':['CDG'],'Belgium':['BRU'],
'Sweden':['ARN'],'Australia':['BNE','SYD','MEL','PER'],'Canada':['YVR','YYZ','YUL'],'Switzerland':['ZRH'],'Italy':['MXP','FCO'],
'Spain':['BCN','MAD'],'Denmark':['CPH'],'Netherlands':['AMS'],'Austria':['VIE'],'New Zealand':['AKL'],'Japan':['HND','KIX'],
'South Korea':['ICN'],'Hong Kong':['HKG']}
def gc(a,b):
    R=6371;la1,lo1,la2,lo2=map(math.radians,(*a,*b));d=math.sin((la2-la1)/2)**2+math.cos(la1)*math.cos(la2)*math.sin((lo2-lo1)/2)**2;return 2*R*math.asin(math.sqrt(d))
def road(a,b):
    u=f'https://router.project-osrm.org/route/v1/driving/{a[1]},{a[0]};{b[1]},{b[0]}?overview=false'
    r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'campus-airport-distance/1.0'}),timeout=30)); time.sleep(1.1)
    return r['routes'][0]['distance']/1000, r['routes'][0]['duration']/60
out={}
for n,t,h in re.findall(r'<tr id="krow-(\d+)" data-tier="(\d)">(.*?)</tr>',s,re.S):
    c=re.findall(r'<td>(.*?)</td>',h,re.S); k=re.sub('<[^>]+>','',c[4]).strip(); p=P[int(n)]; xy=(p['la'],p['lo'])
    code=min(C[k],key=lambda a:gc(xy,A[a]))
    try: km,mn=road(xy,A[code])
    except Exception as e: km,mn=None,None; print('ERR',n,e)
    out[n]={'ap':code,'km':km,'min':mn,'gc':gc(xy,A[code])}
    print(n,p['n'][:30],code,round(km or -1),round(mn or -1),round(out[n]['gc']))
json.dump(out,open('_build/airports.json','w'),indent=1)

# --- tulis label ✈ ke index.html: python3 airports.py --apply (menimpa label lama)
import sys
if '--apply' in sys.argv:
    NM={'LAX':'Los Angeles','SFO':'San Francisco','JFK':'New York JFK','LHR':'London Heathrow','BER':'Berlin','MUC':'München','FRA':'Frankfurt','CDG':'Paris Charles de Gaulle','BRU':'Brussels','ARN':'Stockholm Arlanda','BNE':'Brisbane','SYD':'Sydney','MEL':'Melbourne','PER':'Perth','YVR':'Vancouver','YYZ':'Toronto Pearson','YUL':'Montréal','ZRH':'Zürich','MXP':'Milano Malpensa','FCO':'Roma Fiumicino','BCN':'Barcelona','MAD':'Madrid','CPH':'København','AMS':'Amsterdam Schiphol','VIE':'Wien','AKL':'Auckland','HND':'Tokyo Haneda','KIX':'Osaka Kansai','ICN':'Seoul Incheon','HKG':'Hong Kong'}
    fmt=lambda km: f'{round(km):,}'.replace(',','.')
    dur=lambda m: f'{round(m)} menit' if m<90 else f'{m/60:.1f}'.replace('.',',')+' jam'
    s=open('../index.html').read()
    for n,v in out.items():
        h=re.search(rf'<tr id="krow-{n}" .*?</tr>',s,re.S).group(0)
        h2=re.sub(r' <span class="ap"[^>]*>[^<]*</span>','',h)
        f=re.search(r'<span class="fee [^"]*"[^>]*>[^<]*</span>',h2).group(0)
        ap=f' <span class="ap" title="Bandara internasional utama terdekat: {NM[v["ap"]]} ({v["ap"]}). Jarak jalan ±{fmt(v["km"])} km, ±{dur(v["min"])} berkendara tanpa macet (OSRM/OpenStreetMap).">✈ {v["ap"]}: {fmt(v["km"])} km</span>'
        s=s.replace(h,h2.replace(f,f+ap,1),1)
    open('../index.html','w').write(s); print('label ✈ ditulis ke index.html')
