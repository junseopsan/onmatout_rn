"""아직 게시물이 없는 아사나의 인스타 게시물을 만든다(이미지는 build_post.py 가 채움).

사용: new_posts.py <image_number>...
  - post_order 는 지금 최댓값 다음부터, scheduled_at 은 가장 늦은 예약 다음 시간대부터 하루 2개(KST 12:00, 19:00. 사용자가 정함).
  - 캡션: 아사나 카드 #NNN / 한글 이름 / 영문 이름  데바나가리 / 이름 풀이 / (동작 문구는 build_post 가 채움)
  - 해시태그: #요가 #아사나 #한글이름 #영문이름 #분류 (띄어쓰기 붙임)
"""
import datetime, json, os, sys, urllib.request
URL = os.environ["EXPO_PUBLIC_SUPABASE_URL"]; KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
def api(method, path, body=None, prefer=None):
    h = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
    if body is not None: h["Content-Type"] = "application/json"
    if prefer: h["Prefer"] = prefer
    r = urllib.request.urlopen(urllib.request.Request(URL + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers=h))
    t = r.read(); return json.loads(t) if t else None
last = api("GET", "/rest/v1/marketing_contents?channel=eq.instagram&select=post_order,scheduled_at&order=post_order.desc&limit=1")[0]
latest = api("GET", "/rest/v1/marketing_contents?channel=eq.instagram&select=scheduled_at&order=scheduled_at.desc.nullslast&limit=1")[0]
order = last["post_order"]
KST = datetime.timezone(datetime.timedelta(hours=9)); SLOTS = (12, 19)   # 하루 2개
cur = datetime.datetime.fromisoformat(latest["scheduled_at"]).astimezone(KST)
def next_slot(t):
    for h in SLOTS:
        c = t.replace(hour=h, minute=0, second=0, microsecond=0)
        if c > t: return c
    return (t + datetime.timedelta(days=1)).replace(hour=SLOTS[0], minute=0, second=0, microsecond=0)
for n in sys.argv[1:]:
    a = api("GET", f"/rest/v1/asanas?image_number=eq.{n}&select=id,sanskrit_name_en,sanskrit_name_kr,sanskrit_name,asana_meaning")[0]
    if api("GET", f"/rest/v1/marketing_contents?channel=eq.instagram&asana_id=eq.{a['id']}&select=id"):
        print(n, "이미 게시물 있음"); continue
    c = api("GET", f"/rest/v1/asana_cards?image_number=eq.{n}&select=category,cue&order=sort&limit=1")[0]
    order += 1; cur = next_slot(cur); day = cur
    lines = [f"아사나 카드 #{n}", "", a["sanskrit_name_kr"], f"{a['sanskrit_name_en']}  {a['sanskrit_name']}"]
    if (a.get("asana_meaning") or "").strip(): lines += ["", a["asana_meaning"].strip()]
    # 동작 문구는 카드 뒷면에만 둔다. 캡션에는 넣지 않는다(사용자가 정함, 2026-12).
    tags = " ".join(dict.fromkeys(["#요가", "#아사나", "#" + a["sanskrit_name_kr"].replace(" ", ""), "#" + a["sanskrit_name_en"].replace(" ", ""), "#" + c["category"].replace(" ", "")]))
    api("POST", "/rest/v1/marketing_contents", dict(channel="instagram", status="ready", post_order=order, scheduled_at=day.isoformat(), asana_id=a["id"],
        title=a["sanskrit_name_kr"], caption="\n".join(lines), hashtags=tags, image_urls=[]), prefer="return=minimal")
    print(n, f"#{order:03d}", day.strftime('%Y-%m-%d %H:%M'))
