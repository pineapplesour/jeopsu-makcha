"""심평원 '전국 병의원 및 약국 현황' 엑셀 두 개를 읽어 진료·접수·점심 시간을 분 단위 숫자로 바꾼다.

사용: python scripts/hira.py 1.병원정보서비스.xlsx 4.세부정보.xlsx  →  cache/hira.json
"""
import json, re, sys
from collections import Counter

TIME = re.compile(r"(오전|오후|낮|저녁)?\s*(\d{1,2})\s*(?:[:：시;.]\s*(\d{1,2})?|(?=\d{2}(?!\d))(\d{2}))")


def times(s):
    out = []
    for m in TIME.finditer(s):
        h, mi = int(m[2]), int(m[3] or m[4] or 0)
        if m[1] in ("오후", "저녁") and h < 12:
            h += 12
        if h <= 24 and mi < 60:
            out.append(h * 60 + mi)
    return out


def span(raw):
    """'09시00분 - 17시30분' → [540, 1050]. 두 시각을 읽지 못하면 None"""
    t = times(re.sub(r"(\d{1,2}:\d{2}):00", r"\1", str(raw or "")))
    if len(t) != 2:
        return None
    a, b = t
    if b < a and b <= 720:
        b += 720
    return [a, b] if b > a else None


def reception(raw):
    """접수 마감: 숫자(분) | {'before': n}(진료 끝나기 n분 전) | None(신고 없음·읽지 못함)"""
    s = str(raw or "").strip()
    if not s:
        return None
    m = re.search(r"(?:마감|종료|끝)\s*(?:시간)?\s*(\d{1,2})\s*분\s*전", s)
    if m:
        return {"before": int(m[1])}
    if re.search(r"진료\s*시간과?\s*(?:동일|같)", s):
        return {"before": 0}
    r = span(s)
    if r:
        return r[1]
    t = times(s)
    if len(t) == 1 and re.search(r"까지|^\s*[~\-]", s):
        return t[0] + 720 if t[0] < 480 else t[0]
    return None


def clock(v):
    """930 → 570"""
    try:
        v = int(v)
    except (TypeError, ValueError):
        return None
    return v // 100 * 60 + v % 100 if v and v % 100 < 60 and v <= 2400 else None


def text(v):
    """휴진 안내 칸에는 글 대신 시각만 든 곳도 있다(엑셀이 시각 형식으로 저장)"""
    return re.sub(r"\s+", " ", str(v)).strip()[:60] if v not in (None, "") else None


def rows(path):
    import openpyxl
    it = openpyxl.load_workbook(path, read_only=True).worksheets[0].iter_rows(values_only=True)
    next(it)
    return list(it)


def main(list_path, detail_path):
    detail = {r[0]: r for r in rows(detail_path)}
    out, stat = [], Counter()
    for h in rows(list_path):
        d = detail.get(h[0])
        rec = {"n": h[1], "kind": h[3], "sido": h[5], "gu": h[7], "dong": h[8], "addr": h[10], "tel": h[11], "x": h[28], "y": h[29]}
        if d:
            week = []
            for i in range(7):  # 일~토
                s, e = clock(d[20 + 2 * i]), clock(d[21 + 2 * i])
                if s and e and e < s and e <= 720:
                    e += 720
                week.append([s, e] if s and e and e > s else None)
            rec.update(week=week, lunch=span(d[16]), lunchSat=span(d[17]), rec=reception(d[18]), recSat=reception(d[19]), sun=text(d[8]), hol=text(d[9]))
            stat["시간표 있음"] += any(week)
            stat["평일 접수 마감 있음"] += rec["rec"] is not None
            stat["평일 점심 있음"] += rec["lunch"] is not None
        out.append(rec)
    json.dump(out, open("cache/hira.json", "w"), ensure_ascii=False)
    print(len(out), dict(stat))


if __name__ == "__main__":
    main(*sys.argv[1:3])
