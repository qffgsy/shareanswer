"""Download public activity indicators into a local read-only cache. No credentials required."""
from pathlib import Path
from urllib.request import Request, urlopen
from datetime import datetime,timezone
from hashlib import sha256
from zipfile import ZipFile
import time,csv,concurrent.futures
BASE=Path(__file__).resolve().parents[1]
raw=BASE/'raw'; raw.mkdir(exist_ok=True)
port='https://www.city.yokohama.lg.jp/city-info/yokohamashi/yokohamako/kkihon/tokei/'
sources={'kankou-reiwa7.pdf':'https://www.city.atami.lg.jp/_res/projects/default_project/_page_/001/001/296/kankou-reiwa7.pdf',
'ishibashi.pdf':'https://www.ktr.mlit.go.jp/ktr_content/content/000962455.pdf'}
for filename in ('kankou-reiwa5_03.pdf', 'kankou-reiwa6.pdf'):
    sources[filename]=sources['kankou-reiwa7.pdf'].replace('kankou-reiwa7.pdf',filename)
sources['auto_emissions_FY2024.pdf']='https://www.env.go.jp/content/000443845.pdf'
sources['port2025.xlsx']=port+'geppou-ichiran.files/0127_20260501.xlsx'
(BASE/'inputs').mkdir(exist_ok=True,parents=True)
sources['wharf_codes.pdf']=port+'link.files/02_WharfCodes2021-04.pdf'
for y in range(2022,2025):
    for cat in ('ship','cargo','containers'):
        name=f'{cat}_{y}.zip'
        sources[name]=port+f'ypopendata/YP_opendata_{y}.files/{name}'
def get(item):
    name,url=item
    p=raw/name
    if not p.is_file():
        for i in range(3):
            try:
                req=Request(url,headers={'User-Agent':'KANTO-Y academic analysis of official public statistics'})
                with urlopen(req,timeout=45) as stream: b=stream.read()
                assert b.startswith(b'%PDF-' if name.endswith('.pdf') else b'PK')
                p.write_bytes(b)
                break
            except Exception as ex:
                if i==2:raise
                time.sleep(1+i)
    if name.endswith('.zip'):
        with ZipFile(p) as z:assert not z.testzip()
    print(name,p.stat().st_size,flush=True)
    return name,url,p.stat().st_size,sha256(p.read_bytes()).hexdigest(),datetime.fromtimestamp(p.stat().st_mtime,tz=timezone.utc).isoformat()
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as t: rows=list(t.map(get,sources.items()))
    with (BASE/'inputs'/'official_materials.csv').open('w',encoding='utf-8-sig',newline='') as out:
        writer=csv.writer(out);writer.writerow(['file','url','bytes','sha256','cache_timestamp_utc']);writer.writerows(rows)
