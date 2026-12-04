"""batch_grid.py <batch_dir>/reg.json : 스케치 자르기 + 그림 범위 격자(grid_*.jpg), marks.json, figbox.json(카드 bases 에서) 생성"""
import json, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
F = 4284 / 900; K = 600 / 72
import sys, os
REG = json.load(open(sys.argv[1]))   # {"032_001": ["032", [x0,y0,x1,y1]]} 스케치 장 이름과 _v(900px 폭) 좌표 자르기 범위
os.chdir(os.path.dirname(os.path.abspath(sys.argv[1])))
out = {}; fb = {}
for n in REG:
    b = np.asarray(Image.open(f"bases/{n}_back_base.png").convert("L")) > 128
    ys, xs = np.nonzero(b); fb[n] = [round(xs.min()/K,2), round(ys.min()/K,2), round((xs.max()+1)/K,2), round((ys.max()+1)/K,2)]
for n, (f, box) in REG.items():
    im = Image.open(f"sk/{f}_up.jpg").convert("RGB")
    x0, y0, x1, y1 = [round(v * F) for v in box]; c = im.crop((x0, y0, x1, y1))
    a = np.asarray(c).astype(int); sat = a.max(-1) - a.min(-1); lum = a.mean(-1)
    ink = (lum < 80) & (sat < 45)
    lab, k = ndimage.label(ink); sizes = ndimage.sum(ink, lab, range(1, k + 1))
    objs = ndimage.find_objects(lab)
    # 왼쪽 위 스프링 조각(왼쪽 끝에 붙고 위쪽 60% 안에 있는 덩어리)은 뺀다
    ok = [i + 1 for i, s in enumerate(sizes) if s > 600 and not (objs[i][1].start < c.width * 0.06 and objs[i][0].stop < c.height * 0.6)]
    keep = np.isin(lab, ok)
    ys, xs = np.nonzero(keep); bb = (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
    f2 = min(1000 / c.width, 1000 / c.height)
    out[n] = {"src": f, "box": box, "bbox": bb, "thumb_f": f2}
    d = ImageDraw.Draw(c); bx0, by0, bx1, by1 = bb
    for i in range(11):
        x = bx0 + (bx1 - bx0) * i / 10; y = by0 + (by1 - by0) * i / 10; w = 4 if i in (0, 5, 10) else 2
        d.line([(x, by0 - 300), (x, by1 + 300)], fill=(0, 120, 255), width=w); d.line([(bx0 - 300, y), (bx1 + 300, y)], fill=(0, 120, 255), width=w)
    c.thumbnail((1000, 1000)); c.save(f"grid_{n}.jpg", quality=88)
    print(n, bb, c.size, "card", fb[n], "aspect sk", round((bb[2]-bb[0])/(bb[3]-bb[1]),3), "card", round((fb[n][2]-fb[n][0])/(fb[n][3]-fb[n][1]),3))
o={}; o.update(out); json.dump(o, open("marks.json", "w"), indent=1)
f0={}; f0.update({k:fb[k] for k in out}); json.dump(f0, open("figbox.json", "w"))
