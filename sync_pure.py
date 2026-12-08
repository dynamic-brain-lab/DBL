"""Import public Pure publication listings; fail closed on retrieval errors."""
import json,re,time
from pathlib import Path
from urllib.parse import urljoin
import requests
from bs4 import BeautifulSoup
ROOT=Path(__file__).resolve().parent
BASE='https://pure.amsterdamumc.nl'
TOPICS={'tACS':r'\btacs\b|transcranial alternating current','TMS':r'\br?tms\b|transcranial magnetic stimulation','MEG':r'\bmeg\b|magnetoencephalogra','EEG':r'\beeg\b|electroencephalogra','OPM-MEG':r'\bopm\b|optically pumped magnetomet','Alzheimer’s disease':r'alzheimer','Epilepsy':r'epilep|seizure','tDCS':r'\btdcs\b|transcranial direct current','Brain networks':r'network|connectiv','Computational modelling':r'modell?ing|simulation','Biomarkers':r'biomarker','Excitation–inhibition':r'excitation|inhibition','Brain stimulation':r'stimulation','Neural oscillations':r'oscillat|gamma|theta','Electric-field modelling':r'electric.field','Neuroimaging':r'neuroimaging|\bmri\b','Parkinson’s disease':r'parkinson','Multiple sclerosis':r'multiple sclerosis'}
session=requests.Session(); session.headers['User-Agent']='DynamicBrainLab-publication-sync/1.0'
def get(url):
    time.sleep(1); r=session.get(url,timeout=40); r.raise_for_status(); return BeautifulSoup(r.text,'html.parser')
people=json.loads((ROOT/'pure-members.json').read_text()); records={}
for name,profile in people.items():
    if not profile: continue
    url=profile.rstrip('/')+'/publications/'; seen=set(); count=0
    while url:
        if url in seen: raise RuntimeError('Pagination loop: '+url)
        seen.add(url); soup=get(url); cards=soup.select('.result-container .rendering, li.list-result-item .rendering'); cards=[c for c in cards if c.select_one('h3.title a')]
        if not cards: raise RuntimeError('No parseable records for '+name+'; check profile or portal markup')
        for c in cards:
            a=c.select_one('h3.title a'); title=a.get_text(' ',strip=True); link=urljoin(BASE,a['href']); text=c.get_text(' ',strip=True); date=c.select_one('.date'); date_text=date.get_text(' ',strip=True) if date else text[len(title):]; m=re.search(r'\b(?:19|20)\d{2}\b',date_text)
            if not m: raise RuntimeError('Missing year: '+title)
            year=int(m.group()); key=link.rstrip('/'); row=records.setdefault(key,dict(title=title,year=year,url=link,source=text[len(title):].strip(),members=[],topics=[t for t,pat in TOPICS.items() if re.search(pat,title,re.I)] or ['Other'],pure=True));
            if name not in row['members']: row['members'].append(name)
            count+=1
        nxt=soup.select_one('a[rel=next], a.next, li.next a'); url=urljoin(BASE,nxt['href']) if nxt and nxt.get('href') else None
    print(name,count)
if not records: raise RuntimeError('No records imported')
# Preserve known records for members without a configured profile; match by normalised title.
old=json.loads((ROOT/'publications.json').read_text())
def norm(title): return re.sub(r'[^a-z0-9]', '', title.lower())
by_title={norm(r['title']):r for r in records.values()}
for r in old:
    missing=[n for n in r['members'] if not people.get(n)]
    if not missing: continue
    match=by_title.get(norm(r['title']))
    if match:
        match['members']=sorted(set(match['members']+missing))
    else:
        r['members']=missing; r['pure']=False; records['manual:'+norm(r['title'])]=r

(ROOT/'publications.json').write_text(json.dumps(sorted(records.values(),key=lambda r:(-r['year'],r['title'])),ensure_ascii=False,indent=2)+'\n')
