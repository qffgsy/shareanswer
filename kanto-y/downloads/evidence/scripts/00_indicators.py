"""Extract and cross-check real public statistics. Monthly series only, no interpolation."""
from pathlib import Path
from zipfile import ZipFile
import csv, io, re, unicodedata, hashlib
from collections import defaultdict, Counter
from datetime import date
from calendar import monthrange
from pypdf import PdfReader
from openpyxl import load_workbook
base=Path(__file__).resolve().parents[1]
raw=base/'raw'
out=base/'inputs'
def save(name, data):
    with (out/(name+'.csv')).open('w', encoding='utf-8-sig',newline='') as stream:
        w=csv.DictWriter(stream,fieldnames=data[0].keys())
        w.writeheader()
        w.writerows(data)
for item in csv.DictReader((out/'official_materials.csv').read_text(encoding='utf-8-sig').splitlines()):
    assert hashlib.sha256((raw/item['file']).read_bytes()).hexdigest()==item['sha256']
parking={}
for y,fn in enumerate(['kankou-reiwa5_03.pdf','kankou-reiwa6.pdf','kankou-reiwa7.pdf'],2022):
    t=PdfReader(raw/fn).pages[20].extract_text()
    assert '市営駐車場' in t
    d=[(int(m),int(c.replace(',',''))) for m,c in re.findall(r'^(\d+)\s*月\s*([\d,]+)',t,re.M)]
    assert [m for m,n in d]==list(range(4,13))+[1,2,3]
    total=int(re.search(r'令\s*和\s*'+str(y-2018)+r'\s*年\s*([\d,]+)',t).group(1).replace(',',''))
    assert sum(c for m,c in d)==total
    print('Atami FY',y,total)
    for m,c in d:parking[(y+int(m<4),m)]=c
book=load_workbook(raw/'port2025.xlsx',read_only=True,data_only=True)
# Workbook lines for the three annual series include verified past totals, plus the 2025 preliminary total.
cats={'calls':('ship',8,'p04',[22,24,26,28]),'freight_t':('cargo',10,'p08-09',[13,14,15,16]),'teu':('containers',9,'p14',[16,17,18,19])}
monthly=defaultdict(Counter)
wharf=defaultdict(Counter)
codepage=PdfReader(raw/'wharf_codes.pdf').pages[0].extract_text()
codes={'H':'本牧ふ頭','M':'南本牧ふ頭','D':'大黒ふ頭','R':'みなとみらい'}
for k,v in codes.items():assert re.search(k+r'\s*'+v,codepage)
for cat,(stem,ix,sheet,idx) in cats.items():
    for y in range(2022,2025):
        with ZipFile(raw/f'{stem}_{y}.zip') as z:
            members=[f for f in z.namelist() if f.endswith('.csv')]
            assert len(members)==1
            rows=csv.reader(io.TextIOWrapper(z.open(members[0]),encoding='utf-8-sig'))
            cols=next(rows)
            assert cols[0]=='集計年' and cols[1]=='集計月' and cols[ix] in ['入港隻数','個数（単位：TEU）','貨物トン数']
            for r in rows:
                assert int(r[0])==y
                m=int(r[1]);v=float(r[ix])
                assert 1<=m<=12
                monthly[(y,m)][cat]+=v
                if cat!='calls':
                    assert cols[ix-1]=='ふ頭コード'
                    wharf[(y,r[ix-1])][cat]+=v
    ws=list(book[sheet].values)
    for r in ws:
        label=unicodedata.normalize('NFKC',str(r[0])).replace(' ','')
        if re.fullmatch(r'\d{1,2}月',label): monthly[(2025,int(label[:-1]))][cat]=float(r[1])
    for y,row in enumerate(idx,2022):
        actual=sum(monthly[(y,m)][cat] for m in range(1,13))
        expected=ws[row-1][1]
        print(cat,y,actual,expected)
        assert abs(actual-expected)<0.01, (y,cat,actual,expected)
data=[]
for (y,m),count in sorted(parking.items()):
    s=monthly[(y,m)];assert set(s)==set(cats)
    data.append(dict(month=f'{y}-{m:02}',days=monthrange(y,m)[1],parking=count,calls=int(s['calls']),freight_t=int(s['freight_t']),teu=s['teu'],port_preliminary=int(y==2025)))
assert len(data)==36
save("monthly_activity",data)
outrows=[]
for y in (2022,2023,2024):
    n=sum(monthly[(y,m)]['teu'] for m in range(1,13))
    for k in list(codes)+['other']:
        val=wharf[y,k] if k!='other' else sum((v for (yr,code),v in wharf.items() if yr==y and code not in codes),Counter())
        outrows.append(dict(year=y,code=k,wharf=codes.get(k,'其他设施'),teu=val['teu'],teu_fraction=val['teu']/n,freight_t=val['freight_t']))
    assert abs(sum(r['teu'] for r in outrows if r['year']==y)-n)<0.01
save("wharf_activity",outrows)
# Japan MOE, 2026-11-26 meeting, supplementary material 3, printed pp 68 and 71.
# These are annual on-road *emission estimates* in the policy areas, not station observations.
autom=PdfReader(raw/"auto_emissions_FY2024.pdf")
by_year={}
for page,kind in [(69,"NOx_t_per_year"),(72,"PM_t_per_year")]:
    s=autom.pages[page-1].extract_text()
    tokens=[int(x) for x in re.findall(r'\d+',s.replace(',',''))]
    # page number, four complete 13-member series, then axis labels.
    assert tokens[0]==page-1 and tokens[53]==0 and '首都圏' in s
    for i,pref in enumerate(['埼玉县','千叶县','东京都','神奈川县']):
        for fy,val in zip(range(2022,2025),tokens[1+i*13+10:1+(i+1)*13]):
            by_year.setdefault((pref,fy),dict(region=pref,fiscal_year=fy))[kind]=val
for loc,tonnes,pm in [('埼玉县',7929,453),('千叶县',4292,246),('东京都',9421,522),('神奈川县',7704,369)]:
    # Independently transcribed against the table in PDF p. 19.
    v=by_year[loc,2024]
    assert (v['NOx_t_per_year'],v['PM_t_per_year'])==(tonnes,pm)
assert len(by_year)==12
save('road_emissions',list(by_year.values()))
