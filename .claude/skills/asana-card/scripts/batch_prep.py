"""prep.py <batch_dir> <first> <last> : 스케치 장 바로 세우기 + 시트, 여러 레이어 그림 시트"""
import sys, glob, json, os, re
from PIL import Image, ImageOps, ImageDraw
from psd_tools import PSDImage
B, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
D = glob.glob(os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*/내 드라이브/ONMATOUT/아사나_디자인"))[0]
os.makedirs(f"{B}/sk", exist_ok=True)
def nums(name):
    m = re.findall(r"\d+", name); return [int(x) for x in m[:2]]
files = []
for p in sorted(glob.glob(f"{D}/스케치/*.jpeg")):
    n = os.path.basename(p)[:-5]; ns = nums(n)
    if not ns: continue
    lo, hi = ns[0], (ns[1] if len(ns) > 1 and "~" in n else ns[0])
    if hi < 10 and lo > 10: hi = lo  # "049~50" 같은 경우
    if hi >= a - 0 and lo <= b: files.append(n)
for n in files:
    im = ImageOps.exif_transpose(Image.open(f"{D}/스케치/{n}.jpeg")).convert("RGB")
    up = im.rotate(-90, expand=True) if im.width > im.height else im
    up.save(f"{B}/sk/{n}_up.jpg", quality=92); v = up.copy(); v.thumbnail((900, 1300)); v.save(f"{B}/sk/{n}_v.jpg", quality=85)
print("sketches", files)
ims = [Image.open(f"{B}/sk/{n}_v.jpg").resize((450, 600)) for n in files]
rows = (len(ims) + 3) // 4; sh = Image.new("RGB", (1800, 600 * rows), "white")
for i, im in enumerate(ims):
    sh.paste(im, ((i % 4) * 450, (i // 4) * 600)); ImageDraw.Draw(sh).text(((i % 4) * 450 + 5, (i // 4) * 600 + 585), files[i], fill="red")
sh.save(f"{B}/sketches.jpg", quality=80)
tiles = []
for k in range(a, b + 1):
    f = glob.glob(f"{D}/psd_아사나별/{k:03d}_*.psd")
    if not f: continue
    p = PSDImage.open(f[0])
    for l in sorted([x for x in p if x.name != "배경"], key=lambda x: x.name):
        c = Image.new("RGB", p.size, "white"); t = l.topil().convert("RGBA"); c.paste(t, l.offset, t)
        c = c.crop(Image.eval(c.convert("L"), lambda x: 255 - x).getbbox()); c.thumbnail((330, 280))
        T = Image.new("RGB", (350, 310), "white"); T.paste(c, (10, 25)); ImageDraw.Draw(T).text((5, 5), l.name, fill="red"); tiles.append(T)
rows = (len(tiles) + 4) // 5; sh = Image.new("RGB", (1750, 310 * rows), "white")
for i, t in enumerate(tiles): sh.paste(t, ((i % 5) * 350, (i // 5) * 310))
sh.save(f"{B}/layers.jpg", quality=85); print("layers", len(tiles))
