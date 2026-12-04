"""mapgo.py <batch_dir> <marks.py> : 썸네일 좌표 표시를 카드 pt 로 옮겨 info.json 에 넣고, 렌더 후 비교 이미지와 업로드용 스케치를 만든다"""
import json, sys, subprocess, runpy
from PIL import Image, ImageDraw
B = sys.argv[1]; MARKS = runpy.run_path(sys.argv[2])["MARKS"]
M = json.load(open(f"{B}/marks.json")); FB = json.load(open(f"{B}/figbox.json")); F = 4284 / 900
for n, mk in MARKS.items():
    f = M[n]["thumb_f"]; bx0, by0, bx1, by1 = [v * f for v in M[n]["bbox"]]
    cx0, cy0, cx1, cy1 = FB[n]; sx = (cx1 - cx0) / (bx1 - bx0); sy = (cy1 - cy0) / (by1 - by0)
    P = lambda x, y: [round(cx0 + (x - bx0) * sx, 2), round(cy0 + (y - by0) * sy, 2)]
    j = json.load(open(f"{B}/{n}.json"))
    j["dots"] = [dict(zip(("x", "y"), P(x, y)), r=r, color=c) for x, y, r, c in mk.get("dot", [])]
    j["arrows"] = [{"kind": "line", "from": P(*t), "to": P(*h), "color": c} for t, h, c in mk.get("line", [])]
    j["arrows"] += [{"kind": "both", "from": P(*t), "to": P(*h), "color": c} for t, h, c in mk.get("both", [])]
    j["arrows"] += [{"kind": "curve", "from": P(*t), "to": P(*h), "flip": fl, "color": c} for t, h, fl, c in mk.get("curve", [])]
    import math   # 곡선은 길이에 비례해 굵어지므로 화살촉 쪽 30pt 까지만 쓴다
    for a in j["arrows"]:
        if a["kind"] == "curve":
            (x0, y0), (x1, y1) = a["from"], a["to"]; k = min(1, 30 / max(math.hypot(x1 - x0, y1 - y0), 1e-6))
            a["from"] = [round(x1 + (x0 - x1) * k, 2), round(y1 + (y0 - y1) * k, 2)]
    json.dump(j, open(f"{B}/{n}.json", "w"), ensure_ascii=False)
subprocess.run([f"{B}/render.sh", *MARKS], check=True)
ns = list(MARKS); sh = Image.new("RGB", (980, 660 * len(ns)), "white")
for i, n in enumerate(ns):
    pv = Image.open(f"{B}/out/{n}_미리보기.png"); back = pv.crop((pv.width - 1418, 0, pv.width, 1890)).resize((480, 640))
    b = [round(v * F) for v in M[n]["box"]]; sk = Image.open(f"{B}/sk/{M[n]['src']}_up.jpg").crop(b)
    s2 = sk.copy(); s2.thumbnail((1400, 1400)); s2.save(f"{B}/up/{n}.jpg", quality=88); sk.thumbnail((480, 640))
    y = i * 660; sh.paste(sk, (0, y + 10 + (640 - sk.height) // 2)); sh.paste(back, (495, y + 10)); ImageDraw.Draw(sh).text((5, y), n, fill="red")
sh.resize((735, 495 * len(ns))).save(f"{B}/cmp.jpg", quality=85)
