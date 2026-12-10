import sys, re, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageChops, ImageFilter
from psd_tools import PSDImage
from psd_tools.api.layers import PixelLayer, Group
from psd_tools.constants import Compression
# 사용: make_card.py <asset_dir> <asana_psd> <info.json> <out.psd>
# 환경변수 CARD_BASES=<dir> 이면 웹 편집기용 고정 레이어(앞면 base, 뒷면 base)도 저장한다.
A, SRC, INFO, OUT = sys.argv[1:5]
info = json.load(open(INFO))
# DB(asana_cards) 형식도 받는다: dots [{x,y,r,color}], arrows [{kind:"line",from,to} | {kind:"curve",at,h,rot,flip}]
info["dots"] = [[d["x"], d["y"], d["r"], d.get("color", "yellow")] if isinstance(d, dict) else d for d in info.get("dots", [])]
info["arrows"] = [a if isinstance(a, dict) else {"kind": "line", "from": a[0], "to": a[1]} for a in info.get("arrows", [])]
# 곡선 화살표는 시작점과 끝점(머리)으로도 받는다: {"kind":"curve","from":[x,y],"to":[x,y],"flip":bool}
# 곡선 틀(arrow_curve.png 300x407) 의 꼬리 (1,1), 머리 끝 (250,406), 가운데 (150,203.5) 로 크기, 회전, 위치를 구한다.
CURVE_W, CURVE_H, CURVE_T, CURVE_P = 300, 407, (1, 1), (250, 406)
def curve_from_ends(A, B, flip=False):
    import math
    T = (CURVE_W - CURVE_T[0], CURVE_T[1]) if flip else CURVE_T
    P = (CURVE_W - CURVE_P[0], CURVE_P[1]) if flip else CURVE_P
    C = (CURVE_W / 2, CURVE_H / 2)
    vx, vy = P[0] - T[0], P[1] - T[1]; dx, dy = B[0] - A[0], B[1] - A[1]
    s = math.hypot(dx, dy) / math.hypot(vx, vy)
    th = math.atan2(dy, dx) - math.atan2(vy, vx)          # 화면 기준 시계 방향
    cx, cy = (C[0] - T[0]) * s, (C[1] - T[1]) * s
    at = [A[0] + cx * math.cos(th) - cy * math.sin(th), A[1] + cx * math.sin(th) + cy * math.cos(th)]
    return {"at": at, "h": CURVE_H * s, "rot": -math.degrees(th), "flip": flip}
info["arrows"] = [dict(a, **curve_from_ends(a["from"], a["to"], a.get("flip", False))) if isinstance(a, dict) and a.get("kind") == "curve" and "from" in a else a for a in info["arrows"]]
if "label" in info and "no" not in info: info["no"] = info["label"]
if "label" in info: info["no"] = info["label"]
DPI = 600; K = DPI / 72                       # pt -> px
W, H = round(170.1 * K), round(226.8 * K)     # 60 x 80 mm
px = lambda v: round(v * K)
# BG: 시안(K100)이 화면에 보이는 색. 예전 (35,31,32) 은 PDF 변환값이라 달랐음
BG = (26, 25, 25, 255); INK = (3, 2, 2)
MAPO = f"{A}/fonts/MapoGoldenPier.woff"; SIN = "/System/Library/Fonts/Supplemental/Sinhala MN.ttc"

def text_layer(s, font, size_pt, color, x_pt, y_pt, anchor, stroke_pt=0):
    f = ImageFont.truetype(font, px(size_pt))
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((px(x_pt), px(y_pt)), s, font=f, fill=color, anchor=anchor, stroke_width=round(stroke_pt * K), stroke_fill=color)
    return im

def fit_pt(s, font, size_pt, max_w_pt):
    """글자가 max_w_pt 보다 길면(예: 186 바즈라아사나에서 우르드바 하스타아사나) 넘지 않게 글자 크기를 줄인다."""
    w = ImageFont.truetype(font, px(size_pt)).getlength(s) / K
    return size_pt if w <= max_w_pt else round(size_pt * max_w_pt / w, 2)

FIG = {}
MIN_ARROW = 0   # 스케치 길이를 그대로 따른다
LINE_PT = 1.55
REF_PT_PER_SRC = None   # 아래에서 채움
def figure(color, box_w, box_h, cx, cy, scale):
    # 시안처럼 모든 카드에서 사람 크기(축척)를 같게. 상자를 넘을 때만 줄인다.
    p = PSDImage.open(SRC)
    # info.json 의 "layer"(예: "027_003")로 대표 그림 레이어를 고른다. 없으면 이름순 첫 레이어(NNN_001).
    layers = sorted((x for x in p if x.name != "배경"), key=lambda x: x.name)
    l = next((x for x in layers if x.name == (info.get("layer") or info.get("figure"))), layers[0])
    im = l.topil().convert("RGBA"); a = np.asarray(im).astype(np.float32)
    lum = a[..., :3].mean(-1); alpha = a[..., 3] * np.clip((255 - lum) / 128, 0, 1)   # 선 농도만 남김 (회색 안티앨리어싱은 진하게)
    if info.get("despeck"):   # 그림 밖에 떨어진 작은 잡티(원본 PSD의 점 등)를 지운다. 그림 안의 눈, 점은 그대로.
        from scipy import ndimage
        lab, k = ndimage.label(alpha > 60); sizes = ndimage.sum(np.ones_like(alpha), lab, range(1, k + 1))
        big = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 400])
        ys, xs = np.nonzero(big); keep = np.zeros_like(alpha, bool); keep[max(0, ys.min() - 4):ys.max() + 5, max(0, xs.min() - 4):xs.max() + 5] = True   # 음수면 슬라이스가 비어 그림이 통째로 지워지므로 0 에서 자름
        alpha = np.where(keep, alpha, 0)
    m = Image.fromarray(alpha.clip(0, 255).astype(np.uint8)); m = m.crop(m.getbbox())
    s = min(scale * K, px(box_w) / m.width, px(box_h) / m.height)
    FIG['pt_per_src'] = s / K
    # 시안은 어느 카드든 선 굵기가 약 1.55pt. 최종 해상도에서 재며 굵기를 맞춘다 (시안 측정과 같은 방식).
    def thick(mm):
        w = np.asarray(mm) > 200; area = w.sum()
        edge = sum((w & ~np.roll(w, sh, ax)).sum() for sh in (1, -1) for ax in (0, 1))
        return area / (edge / 2) * 2 / K
    size = (round(m.width * s), round(m.height * s))
    best = None; cur = m
    for passes in range(0, 12):
        if passes: cur = cur.filter(ImageFilter.MaxFilter(3))
        t = thick(cur.resize(size, Image.LANCZOS))
        if best is None or abs(t - LINE_PT) < best[0]: best = (abs(t - LINE_PT), cur, t)
        if t > LINE_PT: break
    if best[2] > LINE_PT + 0.15:          # 원래 더 굵으면 가늘게
        cur = m
        for _ in range(6):
            cur = cur.filter(ImageFilter.MinFilter(3)); t = thick(cur.resize(size, Image.LANCZOS))
            if abs(t - LINE_PT) < best[0]: best = (abs(t - LINE_PT), cur, t)
            if t < LINE_PT: break
    m = best[1]; FIG['line_pt'] = round(best[2], 2)
    m = m.resize((round(m.width * s), round(m.height * s)), Image.LANCZOS)
    im = Image.new("RGBA", m.size, color); im.putalpha(m)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0)); out.paste(im, (px(cx) - m.width // 2, px(cy) - m.height // 2), im)
    return out

def paper():
    tex = Image.open(f"{A}/img_0.png").convert("RGB").rotate(90, expand=True)
    x0, y0, x1, y1 = px(6.9), px(8.0), px(163.4), px(218.5)
    tex = tex.resize((x1 - x0, round(tex.height * (x1 - x0) / tex.width)), Image.LANCZOS).crop((0, 0, x1 - x0, y1 - y0))
    mask = Image.new("L", tex.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, tex.width - 1, tex.height - 1), radius=px(10), fill=255)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0)); tex = tex.convert("RGBA"); tex.putalpha(mask); out.paste(tex, (x0, y0)); return out

def place(asset, x_pt, y_pt, w_pt):
    im = Image.open(f"{A}/{asset}").convert("RGBA"); s = px(w_pt) / im.width
    im = im.resize((px(w_pt), round(im.height * s)), Image.LANCZOS)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0)); out.paste(im, (px(x_pt), px(y_pt)), im); return out

DEVA = "/System/Library/Fonts/Supplemental/Devanagari Sangam MN.ttc"
def deva_layer(t, size_pt, color_hex, x_pt, top_pt):
    # Pillow 에 조합형(raqm) 지원이 없어 PyMuPDF(HarfBuzz)로 렌더링
    if not t: return Image.new("RGBA", (W, H), (0, 0, 0, 0))
    import pymupdf, io
    doc = pymupdf.open(); page = doc.new_page(width=170.1, height=226.8)
    arch = pymupdf.Archive(); arch.add(open(DEVA, "rb").read(), "d.ttc")
    page.insert_htmlbox(pymupdf.Rect(x_pt, top_pt, 165, top_pt + 30),
        f'<p style="font-family:deva; font-size:{size_pt}pt; color:{color_hex}; margin:0; line-height:1">{t}</p>',
        css="@font-face {font-family:deva; src:url(d.ttc);}", archive=arch)
    pm = page.get_pixmap(dpi=DPI, alpha=True)
    im = Image.open(io.BytesIO(pm.tobytes("png"))).convert("RGBA")
    return im.resize((W, H)) if im.size != (W, H) else im

BLUE = (74, 120, 205, 255); YELLOW = (255, 224, 70)
def bezier(pts, n=40):
    if len(pts) == 2: return pts
    (x0, y0), (x1, y1), (x2, y2) = pts
    return [((1-t)**2*x0 + 2*(1-t)*t*x1 + t*t*x2, (1-t)**2*y0 + 2*(1-t)*t*y1 + t*t*y2) for t in [i / n for i in range(n + 1)]]
def arrows_layer(arrows):
    import math
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    st = Image.open(f"{A}/arrow_straight.png").convert("RGBA"); cu = Image.open(f"{A}/arrow_curve.png").convert("RGBA")
    # 양쪽 화살표용 틀: 기본 화살표의 머리쪽 절반과 그 좌우 반전을 이어 붙인다 (선이 끊기지 않게)
    rh = st.crop((st.width // 2, 0, st.width, st.height))
    db = Image.new("RGBA", (rh.width * 2, st.height), (0, 0, 0, 0)); db.paste(rh.transpose(Image.FLIP_LEFT_RIGHT), (0, 0)); db.paste(rh, (rh.width, 0))
    # 화살표 색: 기본 파랑, "orange" 는 더 강하게 힘을 쓰는 곳 (스케치의 주황 화살표)
    ARROW_RGB = {"blue": (64, 100, 161), "orange": (240, 140, 90)}   # 파랑도 시안 화면색으로 칠한다
    def tint(im, color):
        rgb = ARROW_RGB.get(color or "blue")
        if not rgb: return im
        out = Image.new("RGBA", im.size, rgb + (0,)); out.putalpha(im.getchannel("A")); return out
    for a in arrows:
        col = a.get("color") if isinstance(a, dict) else None
        st_c, db_c, cu_c = tint(st, col), tint(db, col), tint(cu, col)
        if isinstance(a, dict) and a.get("kind") == "line":
            a = [a["from"], a["to"]]
        if isinstance(a, dict) and a.get("kind") == "both":   # 양쪽 화살표: {"kind":"both","from":[x,y],"to":[x,y]}
            (x0, y0), (x1, y1) = a["from"], a["to"]; L = math.hypot(x1 - x0, y1 - y0)
            # 머리는 원래 비율 그대로 두고 몸통만 늘린다 (길어져도 머리가 뭉툭해지지 않게)
            Hh = px(5.44 * 0.9); Lp = px(L)
            head = st_c.crop((round(st.width * 0.74), 0, st.width, st.height)); hw = round(head.width * Hh / st.height)
            hw = min(hw, Lp // 2 - 1); head = head.resize((hw, Hh), Image.LANCZOS)
            shaft = st_c.crop((round(st.width * 0.5), 0, round(st.width * 0.74), st.height)).resize((max(1, Lp - 2 * hw), Hh), Image.LANCZOS)
            im = Image.new("RGBA", (Lp, Hh), (0, 0, 0, 0)); im.alpha_composite(head.transpose(Image.FLIP_LEFT_RIGHT), (0, 0))
            im.alpha_composite(shaft, (hw, 0)); im.alpha_composite(head, (Lp - hw, 0))
            im = im.rotate(-math.degrees(math.atan2(y1 - y0, x1 - x0)), expand=True, resample=Image.BICUBIC)
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        elif isinstance(a, dict):            # 곡선: {"at":[x,y], "h":pt, "rot":deg, "flip":bool}
            im = cu_c.transpose(Image.FLIP_LEFT_RIGHT) if a.get("flip") else cu_c
            h = px(a.get("h", 12.35)); im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
            im = im.rotate(a.get("rot", 0), expand=True, resample=Image.BICUBIC)
            cx, cy = a["at"]
        else:                              # 직선: [[x0,y0],[x1,y1]] 꼬리 -> 머리
            (x0, y0), (x1, y1) = a; L = math.hypot(x1 - x0, y1 - y0)
            if L < MIN_ARROW:
                x0, y0 = x1 - (x1 - x0) * MIN_ARROW / L, y1 - (y1 - y0) * MIN_ARROW / L; L = MIN_ARROW
            k = min(1.15, max(0.8, L / 18.33))            # 굵기는 길이에 따라 조금만 변하게
            # 길어져도 머리(<)는 늘이지 않고 몸통만 늘린다. 머리 너비는 원래 비율까지만 (BO cardRender.ts 와 같은 계산)
            Lp, Hh = px(L), px(5.44 * k); hs = round(st.width * 0.74)
            hw = min(round(Lp * 0.26), round((st.width - hs) * Hh / st.height))
            im = Image.new("RGBA", (Lp, Hh), (0, 0, 0, 0))
            im.alpha_composite(st_c.crop((0, 0, hs, st.height)).resize((max(1, Lp - hw), Hh), Image.LANCZOS), (0, 0))
            im.alpha_composite(st_c.crop((hs, 0, st.width, st.height)).resize((max(1, hw), Hh), Image.LANCZOS), (Lp - hw, 0))
            im = im.rotate(-math.degrees(math.atan2(y1 - y0, x1 - x0)), expand=True, resample=Image.BICUBIC)
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        out.alpha_composite(im, (px(cx) - im.width // 2, px(cy) - im.height // 2))
    return out
# 지지점: 번지는 구간 없이 단색 원 여섯 겹 (인쇄에서도 화면과 같게). 각 겹은 (반지름 배수, 배경 위 진하기).
# 주황은 조금 작고 진하게, 가운데에 밝은 심. BO lib/cardRender.ts 의 DOT_STYLE 과 같은 값이다.
DOT_STYLE = {
    "yellow": {"rgb": (255, 222, 83), "rings": ((1.4, 0.14), (1.24, 0.26), (1.08, 0.4), (0.92, 0.56), (0.76, 0.72), (0.6, 0.88)), "core": None},
    "orange": {"rgb": (240, 120, 60), "rings": ((1.26, 0.16), (1.116, 0.27), (0.972, 0.39), (0.828, 0.52), (0.684, 0.65), (0.54, 0.78)), "core": (0.42, (245, 160, 115))},
}
def dots_layer(dots):   # 그림(흰 선) 레이어 아래에 놓는다: 흰 선이 점 위에 그대로 보인다
    SS = 2; im = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    mix = lambda c, a: tuple(round(BG[i] + (c[i] - BG[i]) * a) for i in range(3)) + (255,)
    for dot in dots:
        x, y, r = dot[:3]; st = DOT_STYLE.get(dot[3] if len(dot) > 3 else "yellow", DOT_STYLE["yellow"])
        X, Y = x * K * SS, y * K * SS
        def disc(k, fill):
            R = r * k * K * SS; d.ellipse((X - R, Y - R, X + R, Y + R), fill=fill)
        for k, a in st["rings"]: disc(k, mix(st["rgb"], a))
        if st["core"]: disc(st["core"][0], st["core"][1] + (255,))
    return im.resize((W, H), Image.LANCZOS)

def pill_layer(num, right_pt, cy_pt, text_color, line_color):
    f = ImageFont.truetype(MAPO, px(6.3))
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    l, t, r, b = d.textbbox((0, 0), num, font=f, anchor="lm")
    h = px(9.2); w = (r - l) + px(7)
    x1 = px(right_pt); x0 = x1 - w; y0 = px(cy_pt) - h // 2
    d.rounded_rectangle((x0, y0, x1, y0 + h), radius=h // 2, outline=line_color, width=max(1, px(0.4)))
    d.text(((x0 + x1) / 2, px(cy_pt)), num, font=f, fill=text_color, anchor="mm")
    return im

CATEGORY_KR = {"ForwardBend": "전굴", "BackBend": "후굴", "Inversion": "역자세", "Core": "코어", "Standing": "선 자세",
               "Twist": "비틀기", "Armbalance": "팔 균형", "Basic": "기본", "Rest": "휴식", "SideBend": "측굴"}
def tag_layer(cat, level, x_pt, base_pt, color):
    # 앞면 왼쪽 아래: 분류 + 난이도 점 3개 (채운 점 = 레벨)
    f = ImageFont.truetype(MAPO, px(6.3))
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.text((px(x_pt), px(base_pt)), cat, font=f, fill=color, anchor="ls", stroke_width=1, stroke_fill=color)
    x = d.textbbox((px(x_pt), px(base_pt)), cat, font=f, anchor="ls")[2] + px(3.2)
    r = px(1.05); cy = px(base_pt - 2.2)
    for i in range(3):
        cx = x + r + i * px(3.4)
        if i < level: d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)
        else: d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=color, width=max(1, px(0.35)))
    return im
def cue_layer(t, cx_pt, base_pt, color, max_pt=124, lead_pt=9.5):
    # 한 줄에 안 들어가면 쉼표(없으면 가운데 가까운 띄어쓰기)에서 두 줄로 나눈다.
    f = ImageFont.truetype(MAPO, px(7))
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    lines = [t]
    if t and d.textlength(t, font=f) > px(max_pt):
        if ", " in t:
            i = t.index(", "); lines = [t[:i + 1], t[i + 2:]]
        else:
            sp = [i for i, c in enumerate(t) if c == " "]
            i = min(sp, key=lambda k: abs(k - len(t) / 2)); lines = [t[:i], t[i + 1:]]
    top = base_pt - (len(lines) - 1) * lead_pt / 2 - (2 if len(lines) > 1 else 0)
    for n, line in enumerate(lines):
        d.text((px(cx_pt), px(top + n * lead_pt)), line, font=f, fill=color, anchor="ms")
    return im
def qr_layer(url, x_pt, y_pt, size_pt, dark, light):
    import qrcode
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=1, box_size=20); q.add_data(url); q.make(fit=True)
    img = q.make_image(fill_color=dark[:3], back_color=light[:3]).convert("RGBA").resize((px(size_pt), px(size_pt)), Image.NEAREST)
    mask = Image.new("L", img.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.width - 1, img.height - 1), radius=px(1.5), fill=255)
    img.putalpha(mask); im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); im.paste(img, (px(x_pt), px(y_pt)), img); return im
def logo_right(right_pt, cy_pt, w_pt):
    lg = Image.open(f"{A}/logo_t.png").convert("RGBA"); h = round(px(w_pt) * lg.height / lg.width)
    lg = lg.resize((px(w_pt), h), Image.LANCZOS); im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    im.paste(lg, (px(right_pt) - lg.width, px(cy_pt) - h // 2), lg); return im

solid = lambda c: Image.new("RGBA", (W, H), c)
empty = lambda: Image.new("RGBA", (W, H), (0, 0, 0, 0))
lv = int(info["level"])
# 레이아웃 격자 (pt). 앞뒷면이 같은 격자를 쓴다.
MARGIN = 23.1; RIGHT = 170.1 - MARGIN; BASE = 28.8; PILL_CY = 25.6
MID_X = 85.05; FIG_CY = 115; FIG_SCALE = 0.0725; FIG_BOX = (140, 114)
# 앞면 글자는 종이 패널 테두리에 가깝게
F_MARGIN = 18.6; F_RIGHT = 170.1 - F_MARGIN; F_BASE = 25.6; F_PILL_CY = 22.4

front = [  # 아래에서 위 순서
    ("배경", solid(BG)), ("종이", paper()),
    ("그림", figure(INK + (255,), *FIG_BOX, MID_X, FIG_CY, FIG_SCALE)),
    ("영문 이름", text_layer(info["en"], MAPO, 9, INK, F_MARGIN, F_BASE, "ls", 0.125)),
    ("산스크리트어", deva_layer(info["deva"], 7.5, "#70625c", F_MARGIN - 0.8, F_BASE + 3.6)),
    ("번호", pill_layer(info["no"], F_RIGHT, F_PILL_CY, (112, 98, 92), (160, 148, 140))),
    ("한글 이름", text_layer(info["kr"], MAPO, fit_pt(info["kr"], MAPO, 9, F_RIGHT - F_MARGIN), INK, F_RIGHT, 208.6, "rs", 0.125)),
]
back = [
    ("배경", solid(BG)),
    ("지지점", dots_layer(info.get("dots", []))),
    ("그림 (흰색)", figure((255, 255, 255, 255), *FIG_BOX, MID_X, FIG_CY, FIG_SCALE)),
    ("화살표", arrows_layer(info.get("arrows", []))),
    ("번호", pill_layer(info["no"], F_RIGHT, F_PILL_CY, (170, 162, 150), (110, 104, 96))),
] + ([("분류", text_layer(info["cat"], MAPO, 8.5, (170, 162, 150), F_MARGIN - 0.5, F_BASE, "ls"))] if info.get("cat") else []) + [
    ("동작 문구", cue_layer(info.get("cue", ""), MID_X, 194, (236, 226, 205))),
    ("로고", logo_right(MID_X + 13.5, 210.5, 27)),
]

def trimmed(im):
    bb = im.getchannel("A").getbbox() or (0, 0, 1, 1)
    return im.crop(bb), bb[0], bb[1]

out = PSDImage.new("RGBA", (W, H), color=(255, 255, 255, 255))
groups = []
for gname, layers, visible in [("뒷면", back, False), ("앞면", front, True)]:
    made = []
    for name, im in layers:
        if name.startswith("배경") or name.startswith("종이"): c, l, t = im, 0, 0
        else: c, l, t = trimmed(im)
        nl = PixelLayer.frompil(c, out, "layer", t, l); nl.name = name; made.append(nl)
    g = out.create_group(made, name="grp"); g.name = gname; g.visible = visible
out._record.header.channels = 3
out._record.image_data.compression = Compression.RLE
out._update_preview()
out.save(OUT)
# 미리보기 PNG
def comp(layers):
    c = Image.new("RGBA", (W, H)); [c.alpha_composite(im) for _, im in layers]; return c
f, b = comp(front), comp(back)
# 웹 편집기용 고정 레이어: 앞면은 번호 빼고 전부, 뒷면은 배경과 그림만
import os
if os.environ.get("CARD_BASES"):
    bd = os.environ["CARD_BASES"]; os.makedirs(bd, exist_ok=True)
    key = info.get("figure") or info["no"]   # 그림 레이어 이름(예: 013_003). 같은 아사나 카드가 여러 장이라 레이어로 구분
    comp([l for l in front if l[0] != "번호"]).save(f"{bd}/{key}_front_base.png", optimize=True)
    comp([l for l in back if l[0] in ("배경", "그림 (흰색)")]).save(f"{bd}/{key}_back_base.png", optimize=True)
pv = Image.new("RGB", (W * 2 + px(12), H), (255, 255, 255)); pv.paste(f.convert("RGB"), (0, 0)); pv.paste(b.convert("RGB"), (W + px(12), 0))
pv.save(OUT[:-4] + "_미리보기.png"); print("OK", OUT, W, H, "line_pt", FIG.get("line_pt"))
