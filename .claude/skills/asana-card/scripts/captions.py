import csv, sys
S = sys.argv[1]
rows = list(csv.reader(open(f"{S}/cardno/card_numbers.csv", encoding="utf-8-sig"))); h = rows[0]; ix = {k: i for i, k in enumerate(h)}
COMMON = ["#요가", "#아사나"]
out = [["게시 순서", "카드 번호", "고유 번호", "제목", "캡션", "해시태그", "앞면 이미지", "뒷면 이미지"]]
for i, r in enumerate(rows[1:], 1):
    n = r[ix["고유 번호"]]; kr = r[ix["앞면: 한글 이름"]]; en = r[ix["앞면: 영문 이름"]]; deva = r[ix["앞면: 산스크리트어"]]
    lines = [f"아사나 카드 #{i:03d}", "", kr, f"{en}  {deva}".strip()]
    m = r[ix["이름 풀이(DB 원문)"]].strip()
    if m: lines += ["", m]
    lines += ["", r[ix["뒷면: 동작 문구"]]]
    tags = COMMON + ["#" + kr.replace(" ", ""), "#" + en.replace(" ", ""), "#" + r[ix["분류"]].replace(" ", "")]
    out.append([i, r[ix["카드 번호"]], n, kr, "\n".join(lines), " ".join(dict.fromkeys(tags)), f"{i:03d}_{n}_front.jpg", f"{i:03d}_{n}_back.jpg"])
with open(f"{S}/cardno/instagram_captions.csv", "w", encoding="utf-8-sig", newline="") as f: csv.writer(f).writerows(out)
print(len(out) - 1); print(out[1][4]); print(out[1][5])
