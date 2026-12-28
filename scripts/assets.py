"""글꼴을 화면에 쓰는 글자만 남겨 줄이고, 질문마다, 그리고 접수가 먼저 끝나는 병원마다 공유 그림(1200x630)을 그린다.

사용: python scripts/assets.py 글꼴폴더   (Pretendard-Medium/ExtraBold.otf, BarlowCondensed-SemiBold.ttf)
"""
import json, pathlib, subprocess, sys
from fontTools import subset
from PIL import Image, ImageDraw, ImageFont

src = pathlib.Path(sys.argv[1])
out = pathlib.Path("public")
data = json.load(open("data/week.json"))
text = json.dumps(data, ensure_ascii=False) + "".join(p.read_text() for p in [*pathlib.Path("src").glob("*.js"), pathlib.Path("scripts/build.mjs"), pathlib.Path("scripts/fetch.mjs")])
chars = "".join(sorted(set(text) | {chr(c) for c in range(32, 127)} | set("·“”‘’~…")))
(out / "fonts").mkdir(parents=True, exist_ok=True)
for name, file, keep in [("body-500", "Pretendard-Medium.otf", chars), ("body-800", "Pretendard-ExtraBold.otf", chars), ("num-600", "BarlowCondensed-SemiBold.ttf", "0123456789:%,.편 ")]:
    o = subset.Options(flavor="woff2", layout_features=["kern", "tnum", "palt", "calt"])
    f = subset.load_font(str(src / file), o)
    s = subset.Subsetter(o); s.populate(text=keep); s.subset(f)
    subset.save_font(f, str(out / "fonts" / f"{name}.woff2"), o)

LINE = dict(pediatrics="#f0b400", ent="#4f9a3a", orthopedics="#c8622a", dermatology="#d987a0", ophthalmology="#1d8a99", obgyn="#a4476a", dental="#6fb3c9", oriental="#7c6a45")
NAME = dict(pediatrics="소아과", ent="이비인후과", orthopedics="정형외과", dermatology="피부과", ophthalmology="안과", obgyn="산부인과", dental="치과", oriental="한의원")
big = ImageFont.truetype(str(src / "Pretendard-ExtraBold.otf"), 112)
mid = ImageFont.truetype(str(src / "Pretendard-ExtraBold.otf"), 46)
sm = ImageFont.truetype(str(src / "Pretendard-Medium.otf"), 34)
num = ImageFont.truetype(str(src / "BarlowCondensed-SemiBold.ttf"), 210)
(out / "og").mkdir(exist_ok=True)


def card(name, lines, sub, color):
    im = Image.new("RGB", (1200, 630), "#15181b")
    d = ImageDraw.Draw(im)
    d.text((72, 56), "접수 막차", font=mid, fill="#fff")
    for i, l in enumerate(lines):
        d.text((68, 150 + i * 132), l, font=big, fill="#fff")
    d.rectangle((0, 452, 1200, 630), fill="#fff")
    d.rectangle((72, 498, 900, 514), fill=color)
    for x in range(912, 1110, 22):
        d.rectangle((x, 502, x + 12, 510), fill="#aeb4b8")
    d.ellipse((54, 488, 90, 524), fill="#fff", outline="#15181b", width=8)
    d.ellipse((880, 484, 924, 528), fill="#d3261b")
    d.ellipse((1106, 494, 1130, 518), fill="#fff", outline="#868c91", width=5)
    d.text((54, 548), sub, font=sm, fill="#565d63")
    d.text((902, 548), "접수 끝", font=sm, fill="#d3261b", anchor="ma")
    d.text((1140, 548), "진료 끝", font=sm, fill="#565d63", anchor="ra")
    im.quantize(32).save(out / "og" / f"{name}.png", optimize=True)


def clinic(c):
    """문 닫는 시각과 접수 마감을 같은 크기로 나란히 적어, 받은 사람이 링크를 열기 전에 차이를 본다."""
    im = Image.new("RGB", (1200, 630), "#15181b")
    d = ImageDraw.Draw(im)
    size = 76
    while (name := ImageFont.truetype(str(src / "Pretendard-ExtraBold.otf"), size)).getlength(c["n"]) > 1056:
        size -= 4
    d.text((72, 56), c["n"], font=name, fill="#fff")
    d.text((72, 206), f"{c['day']} 접수", font=mid, fill="#ff8a80")
    d.text((72, 250), c["call"], font=num, fill="#fff")
    d.text((700, 206), "문 닫는 시각", font=mid, fill="#aeb4b8")
    d.text((700, 250), c["close"], font=num, fill="#868c91")
    d.rectangle((0, 480, 1200, 630), fill="#fff")
    d.rectangle((72, 520, 700, 536), fill=LINE[c["dept"]])
    for x in range(712, 1110, 22):
        d.rectangle((x, 524, x + 12, 532), fill="#aeb4b8")
    d.ellipse((54, 510, 90, 546), fill="#fff", outline="#15181b", width=8)
    d.ellipse((680, 506, 724, 550), fill="#d3261b")
    d.ellipse((1106, 516, 1130, 540), fill="#fff", outline="#868c91", width=5)
    d.text((54, 566), "접수 막차, 출처: GenRank.com, 심평원 신고 시간", font=sm, fill="#565d63")
    im.quantize(40).save(out / "og" / f"{c['id']}.png", optimize=True)


JOBS = [("home", ["그 병원, 몇 시에", "나서야 접수될까"], LINE["pediatrics"]), ("found", ["AI가 말한 시각에", f"가면 접수 끝 {data['find']['late']}곳"], LINE["pediatrics"])] + [
    (f"{q['dept']}-{q['region']}", [f"{q['place']} {NAME[q['dept']]}", "몇 시에 나설까"], LINE[q["dept"]]) for q in data["questions"]
]


def draw(job):
    if isinstance(job, dict):
        return clinic(job)
    card(job[0], job[1], "출처: GenRank.com, 심평원 신고 시간", job[2])


if __name__ == "__main__":
    from multiprocessing import Pool
    JOBS += json.loads(subprocess.check_output(["node", "scripts/cards.mjs"]))
    for old in (out / "og").glob("c-*.png"):  # 지난주 병원 그림은 남기지 않는다
        old.unlink()
    with Pool(4) as pool:
        pool.map(draw, JOBS, chunksize=20)
    print(len(JOBS), "장")
