import os as _os; _os.chdir(_os.path.dirname(_os.path.abspath(__file__))); _os.makedirs('_build', exist_ok=True)
import subprocess,json,re
out={}
n=int(re.search(r'Pages:\s+(\d+)',subprocess.run(['pdfinfo','_build/fakta.pdf'],capture_output=True,text=True).stdout).group(1))
names=None
import mkfakta_names as M
for pg in range(1,n+1):
    t=subprocess.run(['pdftotext','-f',str(pg),'-l',str(pg),'-layout','_build/fakta.pdf','-'],capture_output=True,text=True).stdout
    for k,nm in enumerate(M.N,1):
        if str(k) not in out and re.search(r'(?<![A-Z])'+re.escape(nm.upper())+r'(?![A-Z])',t): out[str(k)]=pg
json.dump(out,open('_build/fakta_pages.json','w')); print(out)
