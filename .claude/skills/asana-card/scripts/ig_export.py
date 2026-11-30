import sys
from PIL import Image
prev, out_prefix = sys.argv[1:3]
im = Image.open(prev).convert("RGB"); w, h = 1418, im.height
faces = {"front": im.crop((0, 0, w, h)), "back": im.crop((im.width - w, 0, im.width, h))}
W, H, BG = 1080, 1350, (26, 25, 25)   # 카드 검정과 같은 색으로 채워 테두리가 보이지 않게
for k, f in faces.items():
    ch = H; cw = round(w * ch / h)
    f = f.resize((cw, ch), Image.LANCZOS)
    c = Image.new("RGB", (W, H), BG); c.paste(f, ((W - cw) // 2, (H - ch) // 2))
    c.save(f"{out_prefix}_{k}.jpg", quality=92, optimize=True)
print("ok")
