"""newinfo.py <batch_dir> <figure>=<cue> ... : DB 에서 아사나 정보를 읽어 빈 info.json 을 만든다"""
import json, os, sys, urllib.request
URL=os.environ["EXPO_PUBLIC_SUPABASE_URL"]; KEY=os.environ["SUPABASE_SERVICE_ROLE_KEY"]
B=sys.argv[1]; items=[a.split("=",1) for a in sys.argv[2:]]
nums=",".join(sorted({f[:3] for f,_ in items}))
def get(path):
    r=urllib.request.Request(URL+path,headers={"apikey":KEY,"Authorization":f"Bearer {KEY}"})
    return json.loads(urllib.request.urlopen(r).read())
A={a["image_number"]:a for a in get(f"/rest/v1/asanas?image_number=in.({nums})&select=id,image_number,sanskrit_name_en,sanskrit_name_kr,sanskrit_name,level")}
C={c["image_number"]:c for c in get(f"/rest/v1/asana_cards?image_number=in.({nums})&select=image_number,category&order=sort")}
import csv, glob
CSV={r["고유 번호"]:r for r in csv.DictReader(open(glob.glob(os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*/내 드라이브/ONMATOUT/03_아사나 카드 디자인/카드번호_초안.csv"))[0],encoding="utf-8-sig"))}
for f,cue in items:
    a=A[f[:3]]; cat=C.get(f[:3],{}).get("category","") or CSV.get(f[:3],{}).get("분류","")
    if cue=="CSV": cue=CSV[f[:3]]["뒷면: 동작 문구"]
    json.dump(dict(en=a["sanskrit_name_en"],kr=a["sanskrit_name_kr"],deva=a["sanskrit_name"],level=a["level"],label=f[:3],cat=cat,cue=cue,figure=f,asana_id=a["id"],dots=[],arrows=[]),open(f"{B}/{f}.json","w"),ensure_ascii=False)
    # 그림 밖 잡티(작은 덩어리)가 있으면 despeck 을 켠다 (psd_tools 가 있는 파이썬으로 돌릴 때만)
    try:
        import numpy as np; from psd_tools import PSDImage; from scipy import ndimage
        P=glob.glob(os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*/내 드라이브/ONMATOUT/아사나_디자인/psd_아사나별/"))[0]
        l=[x for x in PSDImage.open(glob.glob(P+f[:3]+"_*.psd")[0]) if x.name==f][0]
        px=np.asarray(l.topil().convert("RGBA")).astype(float); al=px[...,3]*np.clip((255-px[...,:3].mean(-1))/128,0,1)>60
        lab,k=ndimage.label(al); sz=ndimage.sum(al,lab,range(1,k+1)); big=np.isin(lab,[i+1 for i in range(k) if sz[i]>=400])
        ys,xs=np.nonzero(big); ya,xa=np.nonzero(al)
        if xa.min()<xs.min()-5 or xa.max()>xs.max()+5 or ya.min()<ys.min()-5 or ya.max()>ys.max()+5:
            j=json.load(open(f"{B}/{f}.json")); j["despeck"]=True; json.dump(j,open(f"{B}/{f}.json","w"),ensure_ascii=False); cat=(cat or "")+" [잡티 지움]"
    except ImportError: pass
    print(f, a["sanskrit_name_kr"], cat or "(분류 없음)")
