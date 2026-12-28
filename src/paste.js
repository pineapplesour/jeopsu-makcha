// 붙여 넣은 AI 답에서 병원 이름을 찾아 신고된 시간표와 잇는다. 글은 브라우저 밖으로 나가지 않는다.
// table의 한 줄: [이름, 시도, 시군구, 동, 도로명 주소, 전화, x, y, 요일별 시간, 점심, 토 점심, 접수, 토 접수, 일요일 안내, 공휴일 안내, 전국 같은 이름 수]

const stem = (n) => (/(?:치과|한)의원$/.test(n) ? n.replace(/치과의원$/, "치과") : n.replace(/의원$/, ""));
const toClinic = (r) => ({ n: r[0], dong: `${r[1]} ${r[3] || r[2]}`, addr: r[4], tel: r[5], x: r[6], y: r[7], week: r[8], lunch: r[9], lunchSat: r[10], rec: r[11], recSat: r[12], sun: r[13], hol: r[14] });

// 글 속에서 이름이 나온 자리. 앞에 다른 글자가 붙으면(메세나연세소아과 속 연세소아과) 다른 병원이다
function spots(text, name) {
  const out = [];
  for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) if (i === 0 || !/[가-힣A-Za-z0-9]/.test(text[i - 1])) out.push([i, i + name.length]);
  return out;
}

const CITY = /^(?:부산|대구|인천|광주|대전|울산|성남|수원|안양|안산|용인|고양|천안|청주|전주|포항|창원|부천|화성)(?=..+구$)/;
// 글에 그 병원이 있는 시·군·구가 나오는지. "중구"처럼 여러 도시에 있는 이름은 시·도 이름도 함께 나와야 한다
export function inText(text, r) {
  const city = CITY.exec(r[2])?.[0];
  const gu = city ? r[2].slice(city.length) : r[2];
  const sido = r[1] === "전남광주" ? (city ? "광주" : "전남") : r[1].replace(/시$/, "");
  if (/^(?:[동서남북중]|강서|수지)구$/.test(gu)) return text.includes(gu) && text.includes(city || sido);
  if (gu === "광주시") return /경기도? ?광주/.test(text); // 광주광역시와 헷갈리지 않게
  if (text.includes(gu)) return true;
  const root = gu.replace(/[시군구]$/, "");
  return (root.length > 1 && new RegExp(`(?<![가-힣])${root}(?![가-힣]*(?:점|병원|의원|치과))`).test(text)) || Boolean(city && new RegExp(`(?<![가-힣])${city}(?:시|광역시|\\s)`).test(text));
}

// places: [[동네 이름, 시·도]]. "신촌", "둔산"처럼 구 이름이 아닌 동네를 시·도로 바꾸는 데 쓴다
export function findClinics(raw, table, places = []) {
  const text = raw.replace(/\*\*|__|`/g, "").replace(/[ \t]+/g, " ");
  const hits = new Map(); // 글에 나온 이름 → { at, rows }
  for (const r of table) {
    const full = r[0];
    const short = stem(full);
    let at = spots(text, full);
    // "노원삼성정형외과"처럼 '의원'을 뺀 이름은 뒤에 다른 말이 이어지지 않고, 여섯 글자 이상일 때만 받는다
    if (!at.length && short.length >= 6) at = spots(text, short).filter(([, e]) => !/^(?:의원|병원|[가-힣]*점\b)/.test(text.slice(e, e + 4)));
    if (!at.length) continue;
    const key = short;
    (hits.get(key) ?? hits.set(key, { at, rows: [] }).get(key)).rows.push(r);
  }
  // 긴 이름 안에 든 짧은 이름은 버린다
  const all = [...hits.values()];
  const kept = all.filter((h) => !h.at.every(([s, e]) => all.some((o) => o !== h && o.at.some(([a, b]) => a <= s && b >= e && b - a > e - s))));
  const flat = text.replace(/[\s-]/g, "");
  const byTel = (r) => r[5] && flat.includes(r[5].replace(/-/g, ""));
  const byRoad = (r) => {
    const road = /([가-힣\d]+(?:로|길)) ?(\d+(?:-\d+)?)/.exec(r[4]);
    return Boolean(road) && flat.includes((road[1] + road[2]).replace(/-/g, ""));
  };
  const named = new Set(places.filter(([p]) => new RegExp(`(?<![가-힣])${p}`).test(text)).map(([, s]) => s));
  const sameSido = (r) => named.has(r[1].replace(/시$/, "")) || (r[1] === "전남광주" && (named.has("전남") || named.has("광주")));
  const found = [];
  const unsure = [];
  for (const h of kept.sort((a, b) => a.at[0][0] - b.at[0][0])) {
    let rows = h.rows;
    const same = Math.max(...rows.map((r) => r[15]));
    if (same > 1) {
      // 같은 이름이 여럿이면 글에 적힌 전화, 도로명, 동네로 한 곳이 정해질 때만 잇는다
      const near = text.slice(Math.max(0, h.at[0][0] - 60), h.at[0][1] + 220);
      rows = [byTel, byRoad, (r) => inText(text, r) && r[3].length > 1 && near.includes(r[3]), (r) => inText(text, r)].map((c) => h.rows.filter(c)).find((f) => f.length) || [];
    } else if (!byTel(rows[0]) && !byRoad(rows[0]) && !inText(text, rows[0]) && !sameSido(rows[0])) rows = []; // 이름은 하나뿐이지만 글 속 동네와 맞지 않는다
    if (rows.length === 1) found.push(toClinic(rows[0]));
    else unsure.push(h.rows[0][0]);
  }
  return { found, unsure };
}
