"""아사나 하나의 인스타 게시물을 카드 전체로 다시 만든다.

사용: build_post.py <work_dir> <image_number>...
  - DB asana_cards 에서 그 아사나의 카드를 sort 순으로 모두 읽는다(사용자가 BO에서 고친 값 그대로).
  - 카드마다 make_card.py 로 그리고 ig_export.py 로 1080x1350 앞, 뒤를 만든다.
  - asana-cards/{게시순서}_{figure}_{front|back}.jpg 로 올리고 marketing_contents.image_urls 를 앞면 모두, 뒷면 모두 순으로 바꾼다 (앞1, 앞2, 뒤1, 뒤2).
  - 캡션은 사용자가 고친 문장을 살리고, 동작 문구 줄과 색 설명 줄만 지운다(둘 다 캡션에 넣지 않음).
  - 이미 게시된(posted) 게시물은 건드리지 않는다. 확인된(approved) 게시물이 바뀌면 확인을 푼다(BO와 같은 규칙).
환경: onmatout_rn/.env 의 EXPO_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. CARD_PY 는 make_card.py 를 돌릴 파이썬.
"""
import glob, json, os, subprocess, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DRIVE = glob.glob(os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*/내 드라이브/ONMATOUT"))[0]
ASSETS = f"{DRIVE}/03_아사나 카드 디자인/카드_생성_자산"
PSD_DIR = f"{DRIVE}/아사나_디자인/psd_아사나별"
URL = os.environ["EXPO_PUBLIC_SUPABASE_URL"]
KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
PY = os.environ.get("CARD_PY", sys.executable)
PUB = f"{URL}/storage/v1/object/public/marketing-content/asana-cards/"


def api(method, path, body=None, headers=None, raw=None):
    h = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
    h.update(headers or {})
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    if body is not None:
        h["Content-Type"] = "application/json"
    for i in range(4):                    # 저장소가 가끔 520 같은 일시 오류를 내서 몇 번 다시 시도한다
        req = urllib.request.Request(URL + path, data=data, method=method, headers=h)
        try:
            with urllib.request.urlopen(req) as r:
                t = r.read()
                return json.loads(t) if t else None
        except urllib.error.HTTPError as e:
            if e.code < 500 or i == 3: raise
            time.sleep(2 * (i + 1))


def legend(cards):
    dots = [d for c in cards for d in c["dots"]]
    arrows = [a for c in cards for a in c["arrows"]]
    dy = any(d.get("color", "yellow") == "yellow" for d in dots)
    do = any(d.get("color") == "orange" for d in dots)
    blue = [a for a in arrows if a.get("color", "blue") == "blue"]
    ao = any(a.get("color") == "orange" for a in arrows)
    bt = "늘이고 뻗는 방향" if any(a.get("kind") == "curve" for a in blue) else "뻗는 방향"
    out = []
    if dy and do: out.append("노랑은 가볍게, 주황은 강하게 힘을 주는 곳이에요.")
    elif dy: out.append("노랑은 가볍게 힘을 주는 곳이에요.")
    elif do: out.append("주황은 강하게 힘을 주는 곳이에요.")
    if blue and ao: out.append(f"파란 화살표는 {bt}, 주황 화살표는 더 강하게 힘을 쓰는 방향이에요.")
    elif blue: out.append(f"파란 화살표는 {bt}이에요.")
    elif ao: out.append("주황 화살표는 더 강하게 힘을 쓰는 방향이에요.")
    return out


LEGEND_START = ("노랑은", "주황은", "파란 화살표", "주황 화살표")


def rebuild_caption(caption, cards, old_cues):
    """색 설명 줄과 동작 문구 줄을 지운다. 동작 문구는 카드 뒷면에만 두고 캡션에는 넣지 않는다(사용자가 정함, 2026-12)."""
    lines = caption.rstrip().split("\n")
    lines = [l for l in lines if not l.strip().startswith(LEGEND_START)]
    known = set(old_cues) | {c["cue"] for c in cards if c["cue"]}
    lines = [l for l in lines if l.strip() not in known]
    out = []
    for l in lines:                      # 줄을 지우고 남은 빈 줄이 겹치지 않게
        if not l.strip() and (not out or not out[-1].strip()): continue
        out.append(l)
    while out and not out[-1].strip(): out.pop()
    return "\n".join(out)


def main():
    work, nums = sys.argv[1], sys.argv[2:]
    os.makedirs(f"{work}/post", exist_ok=True)
    for n in nums:
        cards = api("GET", f"/rest/v1/asana_cards?image_number=eq.{n}&order=sort,figure&select=*,asanas(sanskrit_name_en,sanskrit_name_kr,sanskrit_name,level)")
        posts = api("GET", f"/rest/v1/marketing_contents?channel=eq.instagram&asana_id=eq.{cards[0]['asana_id']}&select=id,post_order,status,caption,approved_at")
        if not posts:
            print(n, "게시물 없음, 건너뜀"); continue
        post = posts[0]
        if post["status"] == "posted":
            print(n, "이미 게시됨, 건너뜀"); continue
        order = f"{post['post_order']:03d}"
        psd = glob.glob(f"{PSD_DIR}/{n}_*.psd")[0]
        v = int(time.time() * 1000); urls = []
        for c in cards:
            a = c["asanas"]; f = c["figure"]
            info = dict(en=a["sanskrit_name_en"], kr=a["sanskrit_name_kr"], deva=a["sanskrit_name"], level=a["level"],
                        label=c["label"], cat=c["category"], cue=c["cue"], dots=c["dots"], arrows=c["arrows"], figure=f, layer=f)
            if c.get("despeck"): info["despeck"] = True
            ij = f"{work}/post/{f}.json"; json.dump(info, open(ij, "w"), ensure_ascii=False)
            out = f"{work}/post/{f}.psd"
            subprocess.run([PY, "-I", f"{HERE}/make_card.py", ASSETS, psd, ij, out], check=True, capture_output=True)
            subprocess.run([PY, "-I", f"{HERE}/ig_export.py", out[:-4] + "_미리보기.png", f"{work}/post/{order}_{f}"], check=True, capture_output=True)
            for k in ("front", "back"):
                name = f"{order}_{f}_{k}.jpg"
                api("POST", f"/storage/v1/object/marketing-content/asana-cards/{name}",
                    raw=open(f"{work}/post/{name}", "rb").read(), headers={"Content-Type": "image/jpeg", "x-upsert": "true"})
                urls.append(f"{PUB}{name}?v={v}")
        # 순서: 앞면을 카드 순서대로 모두 보여 준 뒤 뒷면을 같은 순서로 (사용자가 정함, 2026-12-05)
        urls = [u for u in urls if "_front.jpg" in u] + [u for u in urls if "_back.jpg" in u]
        cap =rebuild_caption(post["caption"], cards, [c["cue"] for c in cards])
        patch = {"image_urls": urls, "caption": cap}
        if post["approved_at"]: patch.update(approved_at=None, approved_by=None)
        api("PATCH", f"/rest/v1/marketing_contents?id=eq.{post['id']}", body=patch, headers={"Prefer": "return=minimal"})
        print(n, f"#{order}", f"카드 {len(cards)}장, 이미지 {len(urls)}장", "(확인 풀림)" if post["approved_at"] else "")


if __name__ == "__main__":
    main()
