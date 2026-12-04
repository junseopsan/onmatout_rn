"""전체 손 스케치에서 PSD 그림 레이어와 같은 그림을 찾는다(후보만 뽑고, 같은 그림인지는 사람이 본다).

사용: sketch_search.py <work_dir> <figure>...      (예: 007_002 034_002)
  1) 스케치 사진 전체를 바로 세우고(폭 900px) 검은 선 덩어리를 그림 단위로 잘라 <work_dir>/sk_index.json 에 캐시
  2) 레이어 그림과 각 스케치 그림을 같은 크기로 맞춰 선 모양 거리(chamfer)를 재고 가까운 순 3개를 고른다
     사진이 비스듬히 찍혀 가로세로가 늘어난 것은 비율을 맞춰 넣어 흡수하고, 비율 차이는 약하게만 벌점
  3) <work_dir>/search_<figure>.jpg : 왼쪽 레이어 그림, 오른쪽 후보 3개(점수, 스케치 장, 위치)
결과 후보는 <work_dir>/search.json. 좌우 반전은 같은 그림으로 치지 않는다(사용자가 정함).
"""
import glob, json, os, sys
import numpy as np
from PIL import Image, ImageOps, ImageDraw
from psd_tools import PSDImage
from scipy import ndimage

W = sys.argv[1]; FIGS = sys.argv[2:]
ROOT = glob.glob(os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*/내 드라이브/ONMATOUT/아사나_디자인"))[0]
os.makedirs(f"{W}/skv", exist_ok=True)
N = 96


def ink_of(rgb):
    a = rgb.astype(np.int16); lum = a.mean(-1); sat = a.max(-1) - a.min(-1)
    return (lum < 95) & (sat < 50)


def norm(mask):
    ys, xs = np.nonzero(mask)
    m = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = m.shape
    im = Image.fromarray((m * 255).astype(np.uint8)).resize((N, N), Image.BILINEAR)
    return np.asarray(im) > 60, w / h


# 1) 스케치 그림 캐시
idx_path = f"{W}/sk_index.json"
if os.path.exists(idx_path):
    IDX = json.load(open(idx_path))
else:
    IDX = []
    for p in sorted(glob.glob(f"{ROOT}/스케치/*.jpeg")):
        name = os.path.basename(p)[:-5]
        im = ImageOps.exif_transpose(Image.open(p)).convert("RGB")
        if im.width > im.height: im = im.rotate(-90, expand=True)
        im.thumbnail((900, 1300)); im.save(f"{W}/skv/{name}.jpg", quality=85)
        ink = ink_of(np.asarray(im))
        lab, k = ndimage.label(ink); objs = ndimage.find_objects(lab); sizes = ndimage.sum(ink, lab, range(1, k + 1))
        keep = np.zeros_like(ink)
        for i, sl in enumerate(objs):
            h = sl[0].stop - sl[0].start; w = sl[1].stop - sl[1].start
            touches_side = sl[1].start < im.width * 0.05 or sl[1].stop > im.width * 0.95
            if sizes[i] < 40 or (touches_side and h < 60) or (h < 22 and w > 3 * h):  # 잡티, 스프링, 글자 줄
                continue
            keep[lab == i + 1] = True
        grp, g = ndimage.label(ndimage.binary_dilation(keep, iterations=14))
        for j, sl in enumerate(ndimage.find_objects(grp)):
            sub = keep[sl] & (grp[sl] == j + 1)
            h = sl[0].stop - sl[0].start; w = sl[1].stop - sl[1].start
            if sub.sum() < 400 or max(h, w) < 70: continue
            IDX.append({"page": name, "box": [sl[1].start, sl[0].start, sl[1].stop, sl[0].stop]})
    json.dump(IDX, open(idx_path, "w"))
print("스케치 그림 후보", len(IDX))

# 스케치 그림 정규화 (캐시된 작은 사진에서)
pages = {}
SK = []
for c in IDX:
    if c["page"] not in pages: pages[c["page"]] = np.asarray(Image.open(f"{W}/skv/{c['page']}.jpg").convert("RGB"))
    x0, y0, x1, y1 = c["box"]
    m = ink_of(pages[c["page"]][y0:y1, x0:x1])
    if m.sum() < 200: SK.append(None); continue
    SK.append(norm(m))


def chamfer(a, b):
    da = ndimage.distance_transform_edt(~a); db = ndimage.distance_transform_edt(~b)
    return (db[a].mean() + da[b].mean()) / 2


PSD = glob.glob(f"{ROOT}/psd_아사나별/")[0]
out = {}
for f in FIGS:
    l = [x for x in PSDImage.open(glob.glob(f"{PSD}{f[:3]}_*.psd")[0]) if x.name == f][0]
    px = np.asarray(l.topil().convert("RGBA")).astype(np.float32)
    al = px[..., 3] * np.clip((255 - px[..., :3].mean(-1)) / 128, 0, 1) > 60
    lab, k = ndimage.label(al); sz = ndimage.sum(al, lab, range(1, k + 1))
    al = np.isin(lab, [i + 1 for i in range(k) if sz[i] >= 400])   # 잡티 제외
    A, ar = norm(al)
    A = ndimage.binary_dilation(A, iterations=1)
    scores = []
    for i, s in enumerate(SK):
        if s is None: continue
        B, br = s; B = ndimage.binary_dilation(B, iterations=1)
        d = chamfer(A, B) + 4 * abs(np.log(ar / br))
        scores.append((d, i))
    scores.sort()
    top = [dict(score=round(d, 2), **IDX[i]) for d, i in scores[:3]]
    out[f] = top
    # 확인 시트
    t = Image.new("RGB", (4 * 330, 360), "white"); dr = ImageDraw.Draw(t)
    li = Image.fromarray(((~al) * 255).astype(np.uint8)).crop(Image.fromarray((al * 255).astype(np.uint8)).getbbox()).convert("RGB"); li.thumbnail((320, 320))
    t.paste(li, (5, 30)); dr.text((5, 5), f, fill="red")
    for j, c in enumerate(top):
        x0, y0, x1, y1 = c["box"]; pad = 15
        im = Image.open(f"{W}/skv/{c['page']}.jpg").crop((max(0, x0 - pad), max(0, y0 - pad), x1 + pad, y1 + pad)); im.thumbnail((320, 320))
        t.paste(im, (330 * (j + 1) + 5, 30)); dr.text((330 * (j + 1) + 5, 5), f"{c['page']} {c['box']} d={c['score']}", fill="red")
    t.save(f"{W}/search_{f}.jpg", quality=85)
    print(f, [(c["page"], c["score"]) for c in top])
json.dump(out, open(f"{W}/search.json", "w"), ensure_ascii=False, indent=1)
