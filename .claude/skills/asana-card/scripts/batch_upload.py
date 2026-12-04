"""새 카드 업로드: <work_dir> <figure>... (work_dir 에 {figure}.json, bases/, up/{figure}.jpg 가 있어야 함)"""
import json, os, sys, time, urllib.request
from PIL import Image
URL=os.environ["EXPO_PUBLIC_SUPABASE_URL"]; KEY=os.environ["SUPABASE_SERVICE_ROLE_KEY"]
PUB=f"{URL}/storage/v1/object/public/marketing-content/asana-cards/"
def req(method, path, raw=None, body=None, headers=None):
    h={"apikey":KEY,"Authorization":f"Bearer {KEY}"}; h.update(headers or {})
    if body is not None: raw=json.dumps(body).encode(); h["Content-Type"]="application/json"
    with urllib.request.urlopen(urllib.request.Request(URL+path,data=raw,method=method,headers=h)) as r: return r.status
w=sys.argv[1]; v=int(time.time()); rows=[]
for f in sys.argv[2:]:
    j=json.load(open(f"{w}/{f}.json"))
    Image.open(f"{w}/bases/{f}_front_base.png").convert("RGB").save(f"{w}/up/{f}_front_base.jpg",quality=94)
    up=lambda src,dst,ct: req("POST",f"/storage/v1/object/marketing-content/asana-cards/{dst}",raw=open(src,"rb").read(),headers={"Content-Type":ct,"x-upsert":"true"})
    up(f"{w}/up/{f}_front_base.jpg",f"base/{f}_front_base.jpg","image/jpeg"); up(f"{w}/bases/{f}_back_base.png",f"base/{f}_back_base.png","image/png")
    sk=os.path.exists(f"{w}/up/{f}.jpg")
    if sk: up(f"{w}/up/{f}.jpg",f"sketch/{f}.jpg","image/jpeg")
    rows.append(dict(figure=f,sort=int(f[4:]),image_number=f[:3],asana_id=j["asana_id"],label=j["label"],category=j["cat"],cue=j["cue"],
        dots=j["dots"],arrows=j["arrows"],front_base_url=f"{PUB}base/{f}_front_base.jpg?v={v}",back_base_url=f"{PUB}base/{f}_back_base.png?v={v}",
        sketch_url=f"{PUB}sketch/{f}.jpg?v={v}" if sk else None,status="created",despeck=bool(j.get("despeck")),
        sketch_match=j.get("sketch_match") or ("number" if sk else "none")))   # search: 그림 모양 자동 검색으로 찾음(확인 필요)
    print("uploaded",f)
print(req("POST","/rest/v1/asana_cards?on_conflict=figure",body=rows,headers={"Prefer":"resolution=merge-duplicates,return=minimal"}))
