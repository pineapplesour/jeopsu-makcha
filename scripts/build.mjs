// data/week.json으로 site/의 모든 페이지를 만든다. API 키 없이 돈다.
// 사용: node scripts/build.mjs
import fs from "node:fs";
import path from "node:path";
import { DEPTS } from "./fetch.mjs";
import { board, lineMap, saidLine, josa, esc, G, questionUrl, entityUrl, wayUrl } from "../src/board.js";
import { planFor, DAY, hm } from "../src/line.js";
import { cardOf } from "./cards.mjs";

export const ORIGIN = "https://jeopsu-makcha.pages.dev";
const depts = Object.entries(DEPTS).map(([key, d]) => ({ key, ...d }));
const deptOf = Object.fromEntries(depts.map((d) => [d.path, d]));
const { week, hira, find, questions } = JSON.parse(fs.readFileSync("data/week.json", "utf8"));
const weekText = `${+week.slice(5, 7)}월 ${+week.slice(8)}일 주`;
const hiraText = `${hira.slice(0, 4)}년 ${+hira.slice(5)}월`;
const REPO = "https://github.com/pineapplesour/jeopsu-makcha";
const TRAVEL = [5, 10, 15, 20, 30, 40, 50, 60];
const num = (n) => n.toLocaleString("ko-KR");
const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const urls = [];

// 내용이 그대로인 파일은 다시 쓰지 않고, 이번에 만들지 않은 파일은 끝에 지운다
const SITE = process.env.SITE || "site";
const made = new Set();
function put(name, body) {
  const file = path.join(SITE, name);
  made.add(file);
  if (fs.existsSync(file) && fs.readFileSync(file).equals(Buffer.from(body))) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}
function write(url, html) {
  put(path.join(decodeURIComponent(url), url.endsWith("/") ? "index.html" : ""), html);
  if (url.endsWith("/")) urls.push(url);
}

const page = ({ url, title, desc, og, cls, sign, body, tail = "" }) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${ORIGIN}${url}">
<meta property="og:type" content="website"><meta property="og:locale" content="ko_KR"><meta property="og:site_name" content="접수 막차"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${ORIGIN}${url}"><meta property="og:image" content="${ORIGIN}/og/${og}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#15181b"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="preload" href="/fonts/num-600.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/style.css"></head>
<body class="${cls}"><header class="sign"><div class="wrap"><nav class="brand"><a href="/">접수 막차</a><a href="/found/">이번 주 찾은 것</a></nav>${sign}</div></header>
<main class="wrap">${body}</main>
<footer><div class="wrap"><p><strong>출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a></strong> ${weekText} 측정(병원 질문 ${num(questions.length)}개에 AI 6곳이 답한 원문). 진료·접수·점심 시간: 건강보험심사평가원 전국 병의원 및 약국 현황 ${hiraText}(공공누리 출처표시).</p><p>병원이 신고한 시간이라 오늘 사정과 다를 수 있어요. 나서기 전에 전화하세요. 진료의 질을 매기거나 추천하지 않습니다. 숨쉬기 어렵거나 의식이 흐리면 119에 전화하세요.</p><p><a href="${REPO}">코드와 자료 만드는 법</a></p></div></footer>${tail}</body></html>`;

const byRegion = new Map();
for (const q of questions) (byRegion.get(q.region) ?? byRegion.set(q.region, { region: q.region, place: q.place, sido: q.sido, depts: [] }).get(q.region)).depts.push(q.dept);
const places = [...byRegion.values()].sort((a, b) => a.sido.localeCompare(b.sido, "ko") || a.place.localeCompare(b.place, "ko"));
const sidos = Map.groupBy(places, (p) => p.sido);

const form = (q) => `<form id="ask"><select name="region" aria-label="동네">${[...sidos]
  .map(([s, ps]) => `<optgroup label="${s}">${ps.map((p) => `<option value="${p.region}" data-d="${p.depts.join(" ")}"${p.region === q.region ? " selected" : ""}>${p.place}</option>`).join("")}</optgroup>`)
  .join("")}</select> <select name="dept" aria-label="진료과">${depts.map((d) => `<option value="${d.path}"${d.path === q.dept ? " selected" : ""}>${d.name}</option>`).join("")}</select>에 <span><select name="travel" aria-label="가는 데 걸리는 시간">${TRAVEL.map((t) => `<option value="${t}"${t === 20 ? " selected" : ""}>${t}분</option>`).join("")}</select> 걸려 갈 때</span><br><select name="when" aria-label="나서는 날"><option>월요일</option></select> <span><output id="clock">17:00</output>에 나서면 <button type="button" id="now" hidden>지금으로</button></span><input type="range" name="time" min="420" max="1380" step="5" value="1020" aria-label="나서는 시각"></form>`;

const pasteBox = `<details id="paste"><summary>내가 받은 AI 답 붙여 넣기</summary><textarea aria-label="AI 답" rows="5" placeholder="ChatGPT나 네이버가 병원을 알려 준 글을 그대로 붙여 넣으세요"></textarea><p class="do"><button type="button" class="first" id="read">접수 막차 보기</button><button type="button" id="undo" hidden>동네 시간표로 돌아가기</button></p><p class="note">전국에서 시간을 신고한 병원 이름을 찾아요. 글은 이 기기 밖으로 보내지 않아요.</p></details>`;
const askedOf = (q) => `<p class="from">병원 이름은 AI 6곳에 <a data-q href="${questionUrl(q.slug)}">“${esc(q.text)}”</a>라고 물은 답에서 가져왔어요. <a href="${G}">GenRank.com</a> ${weekText} 측정. 시간은 병원이 심평원에 신고한 ${hiraText} 자료예요.</p>`;
const boardBody = (q) => {
  const ctx = { day: 1, holiday: null, leave: 1020, travel: 20, base: `/${q.dept}/${q.region}/`, slug: q.slug };
  return `<section id="mine" hidden></section>${form(q)}${pasteBox}<div id="status" role="status" hidden></div><div id="board" aria-live="polite">${board(q, ctx)}</div>${askedOf(q)}`;
};
const script = (q) => `<script type="application/json" id="q">${json(q)}</script><script type="module" src="/app.js"></script>`;
const pct = (a, b) => Math.round((a / b) * 100);

const factShort = `<section class="fact"><h2>AI는 문 닫는 시각은 말해도 접수가 끝나는 시각은 잘 말하지 않아요</h2><p>${weekText}에 AI 6곳이 병원을 묻는 질문 ${num(questions.length)}개에 답한 글은 ${num(find.answers)}편. 시각이 적힌 답은 ${num(find.clock)}편인데 접수 마감 시각까지 적은 답은 ${num(find.reception)}편이었어요.</p><ul class="bars"><li><span>시각을 적은 답</span><b>${num(find.clock)}편</b><i><u style="width:${pct(find.clock, find.answers)}%"></u></i></li><li><span>접수 마감 시각까지 적은 답</span><b>${num(find.reception)}편</b><i class="r"><u style="width:${pct(find.reception, find.answers)}%"></u></i></li></ul><p><a href="/found/">AI가 말한 시각에 맞춰 가면 접수가 끝나 있는 병원 ${find.late}곳 보기</a></p></section>`;
const index = `<section class="idx">${depts.map((d) => `<h3>${d.name}</h3><p>${places.filter((p) => p.depts.includes(d.path)).map((p) => `<a href="/${d.path}/${p.region}/">${p.place}</a>`).join("")}</p>`).join("")}</section>`;

// 첫 화면 맨 위: 이번 주 답에서 실제로 나온 사례 하나(첫 화면에 보이는 동네에서, 차이가 큰 것)
const home = questions.find((q) => q.slug === "services-health-pediatrics--seoul-nowon") ?? questions[0];
const gap = (c) => toMin(c.said) - toMin(c.call);
const hit = find.cases.filter((c) => c.q === home.slug).sort((a, b) => gap(b) - gap(a))[0] ?? find.cases[0];
const example = hit
  ? `<p>${esc(hit.ai)}${josa(hit.ai, "이", "가")} ${hit.said}까지 진료한다고 한 <a href="/${home.dept}/${home.region}/${encodeURIComponent(hit.slug)}/">${esc(hit.n)}</a>, 접수는 <strong>${hit.call}</strong>에 끝나요. AI가 알려 준 병원에 가기 전에 여세요.</p>`
  : `<p>AI가 알려 준 병원에 가기 전에 여세요. 병원은 문 닫기 전에 접수부터 끝나요.</p>`;

// ---- 만들기 ----
write("/", page({
  url: "/", cls: home.dept, og: "home", title: "접수 막차: AI가 알려 준 병원, 몇 시에 나서야 접수될까",
  desc: `병원은 문 닫기 전에 접수부터 끝나요. AI 6곳이 말한 동네 병원 ${num(find.clinics)}곳에 신고된 접수 마감을 이어, 늦어도 몇 시에 나서야 하는지 보여 줍니다.`,
  sign: `<h1>그 병원, 몇 시에<br>나서야 접수될까</h1>${example}`,
  body: boardBody(home) + factShort + `<p class="do"><a href="/all/">동네 ${places.length}곳, 진료과 ${depts.length}개 모두 보기</a></p>`, tail: script(home),
}));

for (const q of questions) {
  const d = deptOf[q.dept];
  const calls = q.clinics.filter((c) => c.week).map((c) => ({ c, p: planFor(c, 1) })).filter((x) => x.p.call != null).sort((a, b) => b.p.call - a.p.call);
  const top = calls[0];
  const url = `/${q.dept}/${q.region}/`;
  write(url, page({
    url, cls: q.dept, og: `${q.dept}-${q.region}`, title: `${q.place} ${d.name} 접수 막차 | 몇 시에 나서야 접수될까`,
    desc: top ? `AI가 말한 ${q.place} ${d.name} ${q.clinics.length}곳. 월요일에 가장 늦게까지 접수받는 곳은 ${top.c.n}(${hm(top.p.call)}). 가는 시간을 빼고 나설 시각을 알려 드려요.` : `AI가 말한 ${q.place} ${d.name} ${q.clinics.length}곳의 진료시간과 전화번호. 접수 마감이 신고된 곳은 나설 시각까지 보여 줍니다.`,
    sign: `<h1>${q.place} ${d.name},<br>몇 시에 나서야 접수될까</h1>`,
    body: boardBody(q) + `<section class="idx"><h2>${q.place}의 다른 노선</h2><p>${depts.filter((x) => x.path !== q.dept && byRegion.get(q.region).depts.includes(x.path)).map((x) => `<a href="/${x.path}/${q.region}/">${x.name}</a>`).join("")}</p><p><a href="${G}/c/${d.key}">GenRank.com ${d.name} 순위</a></p></section>`,
    tail: script(q),
  }));
  put(`data/${q.dept}/${q.region}.json`, JSON.stringify(q));
  for (const c of q.clinics) {
    if (!c.week) continue;
    const p = planFor(c, 1);
    const curl = `${url}${encodeURIComponent(c.slug)}/`;
    write(curl, page({
      url: curl, cls: q.dept, og: cardOf(c)?.id ?? `${q.dept}-${q.region}`, title: `${c.n} 접수 마감과 진료시간 (${q.place} ${d.name})`,
      desc: `${c.n} 월요일 ${p.state === "open" ? `진료 ${hm(p.open)}~${hm(p.close)}${p.call != null ? `, 접수 마감 ${hm(p.call)}` : ""}` : "휴진"}. ${c.addr}. 가는 시간을 넣으면 늦어도 몇 시에 나서야 하는지 알려 드려요.`,
      sign: `<h1>${esc(c.n)}</h1><p>${esc(c.addr)}</p>`,
      body: `<div id="big"><span>월요일 늦어도</span><b${p.call == null ? ' class="q"' : ""}>${p.call != null ? hm(p.call - 20) : "전화"}</b><span>${p.call != null ? "엔 나서야 접수돼요" : "로 접수 마감을 확인하세요"}</span></div>
<p class="pick">가는 데 <select id="travel" aria-label="가는 데 걸리는 시간">${TRAVEL.map((t) => `<option value="${t}"${t === 20 ? " selected" : ""}>${t}분</option>`).join("")}</select></p>
<p class="do">${c.tel ? `<a class="first" href="tel:${c.tel}">전화 ${c.tel}</a>` : ""}<button type="button" id="cal" hidden>알림 저장</button><a href="${wayUrl(c)}">길 찾기</a><button type="button" id="send">보내기</button></p>${saidLine(c, q.slug)}
<section class="grp"><h2>일주일 노선도</h2><ul class="week rows">${[1, 2, 3, 4, 5, 6, 0].map((i) => { const x = planFor(c, i); return `<li data-day="${i}"><b>${DAY[i]}</b>${x.state === "open" ? lineMap(x) : `<p>${esc(x.why)}</p>`}</li>`; }).join("")}</ul>${c.hol ? `<p class="note">공휴일 안내: ${esc(c.hol)}</p>` : ""}</section>
<p class="from">${c.ai.join(", ")}${josa(c.ai.at(-1), "이", "가")} <a href="${questionUrl(q.slug)}">“${esc(q.text)}”</a>에 답하며 이 병원을 말했어요(<a href="${entityUrl(c.slug)}">GenRank.com의 ${esc(c.n)}</a>, ${weekText} 측정). 시간은 병원이 심평원에 신고한 ${hiraText} 자료이고, ${{ 전화: "AI 답의 전화번호가 신고 목록과 같아", 주소: "AI 답의 주소가 신고 목록과 같아", 이름: "이 지역에 같은 이름이 하나뿐이라" }[c.by]} 이었어요.</p><p><a href="${url}">${q.place} ${d.name} 막차 모두 보기</a></p>`,
      tail: `<script type="application/json" id="c">${json({ ...c, said: undefined, ai: undefined })}</script><script type="module" src="/clinic.js"></script>`,
    }));
  }
}

write("/all/", page({
  url: "/all/", cls: "pediatrics", og: "home", title: "동네별 병원 접수 막차 모두 보기 | 접수 막차",
  desc: `소아과, 이비인후과, 정형외과 등 진료과 ${depts.length}개와 동네 ${places.length}곳의 접수 막차 시간표 ${questions.length}개.`,
  sign: `<h1>동네별 접수 막차</h1><p>진료과를 찾아 동네를 누르세요.</p>`, body: index,
}));

const cases = find.cases.map((c) => ({ ...c, qq: questions.find((q) => q.slug === c.q) })).sort((a, b) => toMin(b.said) - toMin(b.call) - (toMin(a.said) - toMin(a.call)) || a.n.localeCompare(b.n, "ko"));
function toMin(s) { const [h, m] = s.split(":").map(Number); return h * 60 + m; }
write("/found/", page({
  url: "/found/", cls: "pediatrics", og: "found", title: `AI가 말한 시각에 가면 접수가 끝난 병원 ${find.late}곳 | 접수 막차`,
  desc: `${weekText} AI 답 ${num(find.answers)}편을 신고된 접수 마감과 맞춰 봤어요. 시각을 적은 답 ${num(find.clock)}편 가운데 접수 마감까지 적은 답은 ${num(find.reception)}편.`,
  sign: `<h1>AI가 말한 시각에 가면<br>접수가 끝난 병원 ${find.late}곳</h1><p>${weekText}, GenRank.com 측정</p>`,
  body: `<section class="fact"><h2>진료 끝과 접수 끝은 다른 시각이에요</h2><p>AI가 말한 병원 가운데 화요일 접수 마감을 신고한 곳은 ${num(find.withCall)}곳. 그중 ${num(find.earlyCall)}곳(${pct(find.earlyCall, find.withCall)}%)은 진료가 끝나기 10분 넘게 전에 접수를 닫고, ${num(find.half)}곳은 30분 넘게 먼저 닫아요.</p><p>그런데 AI 답 ${num(find.answers)}편에서 시각을 적은 답은 ${num(find.clock)}편, 접수 마감 시각까지 적은 답은 ${num(find.reception)}편이에요.</p>
<ul class="bars">${depts.map((d) => { const b = find.byDept[d.path]; return `<li><span><a href="${G}/c/${d.key}">${d.name}</a> 답 ${b.answers}편 중 시각 ${b.clock}편, 접수 마감까지</span><b>${b.reception}편</b><i><u style="width:${pct(b.clock, b.answers)}%"></u></i><i class="r"><u style="width:${pct(b.reception, b.answers)}%"></u></i></li>`; }).join("")}</ul><p class="note">검은 막대는 시각을 적은 답, 빨간 막대는 접수 마감 시각까지 적은 답의 비율이에요.</p></section>
<section class="grp"><h2>말한 시각과 접수 막차가 다른 곳 <i>${cases.length}</i></h2><p class="note">10분 이상 차이 나는 곳만, 차이가 큰 순서예요. AI가 말한 끝 시각은 병원이 신고한 진료 끝과 같았어요. 틀린 게 아니라 접수 마감이 빠진 답이에요. 신고 시간이 바뀌었을 수도 있으니 전화로 확인하세요.</p><ul class="cases rows">${cases
    .map((c) => `<li class="${c.qq.dept}"><h3><a href="/${c.qq.dept}/${c.qq.region}/${encodeURIComponent(c.slug)}/">${esc(c.n)}</a> <small>${c.qq.place} ${deptOf[c.qq.dept].name}</small></h3>${saidLine({ said: [c] }, c.q)}</li>`).join("")}</ul></section>`,
}));

for (const f of ["style.css", "app.js", "board.js", "line.js", "clinic.js", "paste.js"]) put(f, fs.readFileSync(`src/${f}`));
put("data/timetable.json", fs.readFileSync("data/timetable.json"));
for (const f of fs.readdirSync("public", { recursive: true })) if (fs.statSync(`public/${f}`).isFile()) put(f, fs.readFileSync(`public/${f}`));
put("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);
put("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${ORIGIN}${u}</loc><lastmod>${week}</lastmod></url>`).join("")}</urlset>`);
write("/404.html", page({ url: "/404.html", cls: "pediatrics", og: "home", title: "없는 역이에요 | 접수 막차", desc: "주소를 찾지 못했어요.", sign: "<h1>없는 역이에요</h1><p>이번 주 AI 답에서 빠졌거나 주소가 바뀐 병원일 수 있어요.</p>", body: `<p class="do"><a class="first" href="/">동네와 진료과 고르기</a></p>` }));
for (const f of fs.readdirSync(SITE, { recursive: true })) { const full = path.join(SITE, f); if (fs.statSync(full).isFile() && !made.has(full)) fs.unlinkSync(full); }
// README의 "찾은 것" 숫자도 같은 자료로 맞춘다
const readme = fs.readFileSync("README.md", "utf8");
const found = `<!-- found -->
## ${weekText} 자료에서 찾은 것

- 병원 질문 ${num(questions.length)}개에 AI 6곳이 답한 글 ${num(find.answers)}편 가운데 시각을 적은 답은 ${num(find.clock)}편, 접수 마감 시각까지 적은 답은 ${num(find.reception)}편입니다.
- AI가 말한 병원 중 화요일 접수 마감이 신고된 ${num(find.withCall)}곳 가운데 ${num(find.earlyCall)}곳(${pct(find.earlyCall, find.withCall)}%)은 진료가 끝나기 10분 이상 전에 접수를 닫습니다.
- AI가 말한 끝 시각이 신고된 진료 끝과 똑같은데도, 그 시각에 맞춰 가면 접수가 10분 이상 전에 끝나 있는 병원이 ${find.late}곳입니다. 틀린 답이 아니라 접수 마감이 빠진 답입니다. 답 원문과 함께 [이번 주 찾은 것](${ORIGIN}/found/)에 모두 적었습니다.
<!-- /found -->`;
const next = readme.replace(/<!-- found -->[\s\S]*<!-- \/found -->/, () => found);
if (next !== readme) fs.writeFileSync("README.md", next);
console.log(`${weekText}: 페이지 ${urls.length}개`);
