import os as _os; _os.chdir(_os.path.dirname(_os.path.abspath(__file__))); _os.makedirs('_build', exist_ok=True)
import re, subprocess
subprocess.run(['python3','mkprint3.py'],check=True)
s=open('_build/target-kampus-a3-lengkap.html').read()
W=[1.26, 2.23, 9.6, 4.6, 3.79, 3.9, 7.69, 7.18, 6.01, 4.66, 6.01, 4.85, 3.59, 5.43, 5.43, 1.75, 1.75, 1.75, 1.75, 1.75, 13.47]
s=re.sub(r'<colgroup>.*?</colgroup>','<colgroup>'+''.join(f'<col style="width:{w}%">' for w in W)+'</colgroup>',s,flags=re.S)
s=s.replace("family=DM+Sans:wght@400;500;700","family=Archivo+Narrow:wght@400;600;700").replace("'DM Sans'","'Archivo Narrow'").replace("font:6pt/1.15 ","font:6pt/1.12 ")
s=re.sub(r'<div class="ft">.*?</div>\s*</div>\s*<script>', '</div>\n<script>', s, count=1, flags=re.S)
s=s.replace(' · <b>Pendanaan:</b>','<br><b>Pendanaan:</b>').replace('<th>Anotasi (hunian · pendanaan)</th>','<th>Anotasi</th>')
s=s.replace('</strong> <span class="muted">','</strong><br><span class="muted">')
t=[s.count(f'<span class="tier t{k}">') for k in (1,2,3)]
s=re.sub(r'68 kampus · Tier 1 \(\d+\) · Tier 2 \(\d+\) · Tier 3 \(\d+\)', f'{sum(t)} kampus · Tier 1 ({t[0]}) · Tier 2 ({t[1]}) · Tier 3 ({t[2]})', s)
s=s.replace('>Ya (prioritas/terbatas)<','>Ya (prioritas/<br>terbatas)<')
s=s.replace('</span> · <span class="fee','</span><br><span class="fee')
open('_build/final4.html','w').write(s); print(t)
