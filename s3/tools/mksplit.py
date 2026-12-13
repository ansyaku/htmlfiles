import os as _os; _os.chdir(_os.path.dirname(_os.path.abspath(__file__))); _os.makedirs('_build', exist_ok=True)
import re
s=open('_build/final4.html').read()
i=s.index('<div id="pg">'); j=s.index('<script>',i)
body=s[i:j]
hd=re.search(r'<div class="hd">.*?</div>',body,re.S).group(0)
tstart=body.index('<table>'); tb0=body.index('<tbody>',tstart)+7; tb1=body.index('</tbody>')
thead=body[tstart:tb0]; rows=re.findall(r'<tr class="t(\d)">.*?</tr>',body[tb0:tb1],re.S)
allrows=re.findall(r'(<tr class="t(\d)">.*?</tr>)',body[tb0:tb1],re.S)
T={k:[r for r,t in allrows if t==k] for k in '123'}
import html as _h
idx=open('../index.html').read()
neg={int(n):re.sub('<[^>]+>','',re.findall(r'<td>(.*?)</td>',h_,re.S)[4]).strip() for n,t_,h_ in re.findall(r'<tr id="krow-(\d+)" data-tier="(\d)">(.*?)</tr>',idx,re.S)}
ORD=['Netherlands','Belgium','France','Spain','Denmark','Germany','Switzerland','Austria','Italy','Sweden','United Kingdom','United States','Canada','Japan','South Korea','Hong Kong','Australia','New Zealand']
ID={'Spain':'Spanyol','Denmark':'Denmark','Netherlands':'Belanda','Belgium':'Belgia','France':'Prancis','Germany':'Jerman','Switzerland':'Swiss','Austria':'Austria','Italy':'Italia','Sweden':'Swedia','United Kingdom':'Inggris (UK)','United States':'Amerika Serikat','Canada':'Kanada','Japan':'Jepang','South Korea':'Korea Selatan','Hong Kong':'Hong Kong','Australia':'Australia','New Zealand':'Selandia Baru'}
def num(r): return int(re.search(r'<td>(\d+)</td>',r).group(1))
for k in '12':
    for r in T[k]: assert neg[num(r)] in ORD, neg[num(r)]
    T[k].sort(key=lambda r:(ORD.index(neg[num(r)]),num(r)))
import json
M={}
for k in '12':
    for ix,r in enumerate(T[k],1): M[num(r)]=ix
json.dump({str(k):v for k,v in M.items()},open('_build/renum.json','w'))
def fix(r): return re.sub(r'^(<tr class="t\d"><td>)\d+(</td>)',lambda m:m.group(1)+str(M[num(r)])+m.group(2),r)
def grp(rows):
    o=[];last=None
    for r in rows:
        c=neg[num(r)]
        if c!=last:
            k=sum(1 for x in rows if neg[num(x)]==c)
            o.append(f'<tr class="grp"><td colspan="24">{ID[c]} · {k} kampus</td></tr>'); last=c
        o.append(fix(r))
    return o
def page(pid,title,rows):
    hh=hd.replace('Target Kampus S3 · 2 Tier',title)
    return f'<div class="pg" id="{pid}">{hh}{thead}{"".join(rows)}</tbody></table></div>'
def cut(rows): return sum(1 for r in rows if ORD.index(neg[num(r)])<=ORD.index('United Kingdom'))
h1=cut(T['1']); h2=cut(T['2'])
E='Eropa &amp; Inggris'; A='Amerika, Asia, Australia/NZ'; A1='Amerika &amp; Australia'
out=(page('pg1',f"Target Kampus S3 · Tier 1 ({len(T['1'])}) — {E}",grp(T['1'][:h1]))+page('pg2',f"Target Kampus S3 · Tier 1 ({len(T['1'])}) — {A}",grp(T['1'][h1:]))
 +page('pg3',f"Target Kampus S3 · Tier 2 ({len(T['2'])}) — {E}",grp(T['2'][:h2]))+page('pg4',f"Target Kampus S3 · Tier 2 ({len(T['2'])}) — {A}",grp(T['2'][h2:])))
print(len(T['1']),h1,len(T['2']),h2)

js='''<script>
document.fonts.ready.then(()=>{const pxmm=96/25.4,H=(297-10)*pxmm-4;let t='';document.querySelectorAll('.pg').forEach(el=>{let lo=2.5,hi=12;for(let k=0;k<20;k++){const m=(lo+hi)/2;el.style.setProperty('--fs',m+'pt');if(el.scrollHeight<=H)lo=m;else hi=m;}el.style.setProperty('--fs',lo+'pt');t+=lo.toFixed(2)+' ';});document.title='fs '+t;});
</script></body></html>'''
pre=s[:i].replace('</style>','.grp td{background:#e9eef8!important;color:var(--navy);font-weight:700;padding:.4mm 1mm;border-top:.8pt solid var(--gold)}</style>').replace('#pg{font-size:var(--fs)}','.pg{font-size:var(--fs);break-after:page;page-break-after:always;overflow:hidden} .pg:last-child{break-after:auto;page-break-after:auto}')
assert '.pg{font-size' in pre
open('_build/final6.html','w').write(pre+out+js)
