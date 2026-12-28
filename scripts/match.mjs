// AI 답에 나온 병원 이름을 심평원 목록과 짝짓고, 화면에 쓸 만큼만 줄여 data/week.json에 적는다.
// 사용: node scripts/match.mjs   (cache/answers-*.json 가운데 가장 새 주, cache/hira.json)
import fs from "node:fs";
import { factsOf } from "../src/hours-in-text.js";
import { quoteFor, linesWith, cutAtOthers } from "../src/quotes.js";
import { planFor, hm } from "../src/line.js";
import { DEPTS } from "./fetch.mjs";

export const AI = {
  "openai/gpt-6-luna": "ChatGPT",
  "anthropic/claude-haiku-5.5": "Claude",
  "google/gemini-3.5-flash-lite": "Gemini",
  "serpapi/google-ai-overview": "구글 AI 개요",
  "serpapi/naver-ai-mode": "네이버 AI탭",
  "serpapi/naver-ai-overview": "네이버 AI 브리핑",
};

export const norm = (s) => String(s).replace(/\([^)]*\)/g, "").replace(/[\s·.,\-&'’]/g, "");
// "노원삼성정형외과"와 "노원삼성정형외과의원"을 잇기 위해 끝의 종별 이름을 뗀다
export const stem = (s) => norm(s).replace(/(치과의원|한의원|의원)$/, (m) => ({ 치과의원: "치과", 한의원: "한의원", 의원: "" })[m]);

const shortSido = (n) =>
  n.replace(/특별자치도$|특별자치시$|광역시$|특별시$/, "").replace(/^(충청|경상|전라)(북|남)도$/, (_, a, b) => ({ 충청: "충", 경상: "경", 전라: "전" })[a] + b).replace(/도$/, "");

export function inRegion(h, region, parent) {
  // 2026년 9월 표는 광주를 "전남광주 / 광주서구"처럼 전남과 묶어 적는다. 경기도 광주시와 섞이지 않게 따로 본다
  if ((parent || region).name_ko === "광주광역시") return /광주$/.test(h.sido) && String(h.gu).startsWith("광주") && (!parent || h.gu === `광주${region.name_ko}`);
  if (!String(h.sido).startsWith(shortSido((parent || region).name_ko).slice(0, 2))) return false;
  if (!parent) return true;
  const s = region.name_ko.replace(/시 /, "");
  return s.endsWith("시") ? String(h.gu).startsWith(s.slice(0, -1)) : String(h.gu).endsWith(s);
}

// 답에 적힌 전화·도로명이 목록과 다르면 이름이 같아도 다른 병원으로 본다
export function sameplace(facts, h) {
  const tel = facts.filter((f) => f.key === "전화").map((f) => f.value);
  const road = facts.filter((f) => f.key === "주소").map((f) => f.value);
  const flat = String(h.addr).replace(/\s/g, "");
  if (tel.includes(phone(h.tel, h.sido, h.gu))) return "전화";
  if (road.some((r) => flat.includes(r.replace(/\s/g, "")))) return "주소";
  if (road.length) return null;
  return "이름";
}

const AREA = { 서울: "02", 경기: "031", 인천: "032", 강원: "033", 충남: "041", 대전: "042", 충북: "043", 세종: "044", 부산: "051", 울산: "052", 대구: "053", 경북: "054", 경남: "055", 전남: "061", 광주: "062", 전북: "063", 제주: "064" };
// 지역번호가 빠졌거나 숫자로 저장돼 앞자리 0이 사라진 전화번호를 되살린다
export function phone(raw, sido, gu = "") {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (!/^[01]/.test(d)) d = d.length >= 9 ? `0${d}` : (AREA[String(gu).startsWith("광주") && sido !== "경기" ? "광주" : String(sido).slice(0, 2)] || "") + d;
  if (/^1\d{7}$/.test(d)) return `${d.slice(0, 4)}-${d.slice(4)}`;
  const m = d.match(/^(02|0\d{2})(\d{3,4})(\d{4})$/);
  return m ? m.slice(1).join("-") : "";
}

const RECEPTION = /접수\s?(?:마감|종료|가능)|접수는|까지\s?접수|마감\s?\d+\s?분\s?전/;
const CLOCK = /\d{1,2}:\d{2}|\d{1,2}\s?시|\d+\s?분\s?전/;
export const saysReception = (text) => text.split(/[\n.]\s|\n/).some((s) => RECEPTION.test(s) && CLOCK.test(s));
const WEEKDAY = { 월요일: 1, 화요일: 2, 수요일: 3, 목요일: 4, 금요일: 5, 토요일: 6 };

// AI가 말한 끝 시각에 맞춰 가면 접수가 끝나 있는 요일을 찾는다
// 말한 끝 시각이 신고된 진료 끝과 똑같을 때만 센다. 요일을 잘못 읽은 문장이나 시간이 바뀐 병원이 섞이지 않게 하려는 것이다
export function lateBy(facts, clinic) {
  for (const f of facts) {
    if (!f.value.includes("~")) continue;
    const [h, m] = f.value.split("~")[1].split(":").map(Number);
    const end = h * 60 + m;
    const days = f.key === "평일" ? [1, 2, 3, 4, 5] : WEEKDAY[f.key] ? [WEEKDAY[f.key]] : [];
    for (const d of days) {
      const p = planFor(clinic, d);
      if (p.state === "open" && p.call != null && end === p.close && end - p.call >= 10) return { day: f.key, said: hm(end), call: hm(p.call), src: f.src.slice(0, 140) };
    }
  }
  return null;
}

function main() {
  const latest = fs.readdirSync("cache").filter((f) => /^answers-.*\.json$/.test(f)).sort().at(-1);
  const { week, regions, results } = JSON.parse(fs.readFileSync(`cache/${latest}`, "utf8"));
  const hira = JSON.parse(fs.readFileSync("cache/hira.json", "utf8"));
  const exact = new Map();
  const loose = new Map();
  const add = (map, k, h) => (map.get(k) ?? map.set(k, []).get(k)).push(h);
  for (const h of hira) {
    add(exact, norm(h.n), h);
    add(loose, stem(h.n), h);
  }
  const KEY = { pediatrics: /소아/, ent: /이비인후/, orthopedics: /정형외과/, dermatology: /피부과/, ophthalmology: /안과/, obgyn: /산부인과|여성의원|여성병원/, dental: /치과/, oriental: /한의원|한방병원/ };
  const rid = new Map(regions.map((r) => [r.id, r]));
  const count = { answers: 0, clock: 0, reception: 0, mentions: 0, matched: 0 };
  const byDept = {};
  const questions = [];
  const lateAll = new Map();
  const clinicsSeen = new Map();

  for (const q of results) {
    const dept = DEPTS[q.question.categories[0]];
    const region = rid.get(q.question.region_id);
    if (!dept || !region) continue;
    const parent = region.parent_id ? rid.get(region.parent_id) : null;
    const D = (byDept[dept.path] ??= { answers: 0, clock: 0, reception: 0 });
    const found = new Map();
    const unknown = new Map();
    for (const a of q.responses) {
      const text = a.response_text;
      if (!text) continue;
      const clock = /\d{1,2}:\d{2}|\d{1,2}\s?시(?!간)/.test(text);
      const rec = saysReception(text);
      for (const c of [count, D]) (c.answers++, (c.clock += clock), (c.reception += rec));
      const names = (a.entities || []).map((e) => e.name);
      for (const e of a.entities || []) {
        count.mentions++;
        const name = e.name.replace(/\s*\([^)]*\)/g, "").trim();
        const others = names.filter((n) => n !== e.name);
        const about = [...new Set([quoteFor(text, name, 1200, others), ...linesWith(text, name)].filter(Boolean).map((t) => cutAtOthers(t, name, others)))].join(" . ");
        const facts = factsOf(about, { withSrc: true });
        let hits = (exact.get(norm(name)) || []).filter((h) => inRegion(h, region, parent));
        if (!hits.length) hits = (loose.get(stem(name)) || []).filter((h) => inRegion(h, region, parent));
        // 신촌처럼 구 경계에 걸친 동네: 전국에 하나뿐인 이름이고 시·도가 같으면 옆 구에 있어도 잇는다
        if (!hits.length) {
          const all = exact.get(norm(name)) || [];
          if (all.length === 1 && inRegion(all[0], parent || region, null)) hits = all;
        }
        // 같은 이름이 여럿이면 답에 적힌 전화나 주소로 한 곳이 정해질 때만 쓴다
        const how = hits.map((h) => [h, sameplace(facts, h)]).filter(([, w]) => w);
        const sure = how.filter(([, w]) => w !== "이름");
        const pick = sure.length === 1 ? sure[0] : how.length === 1 && hits.length === 1 ? how[0] : null;
        if (!pick) {
          if (!hits.length) unknown.set(name, e.slug);
          continue;
        }
        count.matched++;
        const [h, by] = pick;
        const c = found.get(h) ?? found.set(h, { slug: e.slug, by, ai: [], said: [], rec: false }).get(h);
        if (by !== "이름") c.by = by;
        if (!c.ai.includes(AI[a.model_id])) c.ai.push(AI[a.model_id]);
        const mine = saysReception(about);
        c.rec ||= mine;
        const late = mine ? null : lateBy(facts, h);
        if (late) c.said.push({ ai: AI[a.model_id], ...late });
      }
    }
    const clinics = [...found].map(([h, c]) => {
      clinicsSeen.set(h, h);
      const out = { slug: c.slug, n: h.n, dong: h.dong || "", addr: h.addr, tel: phone(h.tel, h.sido, h.gu), x: h.x && +(+h.x).toFixed(5), y: h.y && +(+h.y).toFixed(5), by: c.by, ai: c.ai };
      if (h.week?.some(Boolean)) Object.assign(out, { week: h.week, lunch: h.lunch, lunchSat: h.lunchSat, rec: h.rec, recSat: h.recSat, sun: h.sun, hol: h.hol });
      if (c.said.length) {
        out.said = c.said;
        lateAll.set(h, { n: h.n, slug: c.slug, q: q.question.slug, ...c.said[0] });
      }
      return out;
    });
    clinics.sort((a, b) => Boolean(b.week) - Boolean(a.week) || b.ai.length - a.ai.length || a.n.localeCompare(b.n, "ko"));
    // AI 답에 없던 병원 가운데 접수 마감을 신고했고 늦게까지 받는 곳(이름에 진료과가 있는 곳만)
    const rest = hira
      .filter((h) => h.rec != null && KEY[dept.path].test(h.n) && !found.has(h) && inRegion(h, region, parent))
      .map((h) => [h, Math.max(...[1, 2, 3, 4, 5].map((d) => planFor(h, d).call ?? 0))])
      .filter(([, late]) => late)
      .sort((a, b) => b[1] - a[1] || a[0].n.localeCompare(b[0].n, "ko"))
      .slice(0, 10)
      .map(([h]) => ({ n: h.n, dong: h.dong || "", addr: h.addr, tel: phone(h.tel, h.sido, h.gu), x: +(+h.x).toFixed(5), y: +(+h.y).toFixed(5), week: h.week, lunch: h.lunch, lunchSat: h.lunchSat, rec: h.rec, recSat: h.recSat, sun: h.sun, hol: h.hol }));
    questions.push({
      dept: dept.path, region: region.slug, sido: shortSido((parent || region).name_ko), slug: q.question.slug, text: q.question.text,
      place: q.question.text.replace(new RegExp(`\\s*${dept.name}.*$`), "") || region.name_ko, clinics, rest, unknown: unknown.size,
    });
  }
  const timed = [...clinicsSeen.keys()].filter((h) => h.week?.some(Boolean));
  const gaps = timed.map((h) => planFor(h, 2)).filter((p) => p.state === "open" && p.call != null);
  const find = {
    ...count, questions: questions.length, clinics: clinicsSeen.size, timed: timed.length,
    withCall: gaps.length, earlyCall: gaps.filter((p) => p.close - p.call >= 10).length, half: gaps.filter((p) => p.close - p.call >= 30).length,
    late: lateAll.size, byDept, cases: [...lateAll.values()],
  };
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync("data/week.json", JSON.stringify({ week, hira: "2026-09", find, questions }));
  // 붙여 넣은 답에서 병원을 찾는 데 쓰는 전국 시간표(시간을 신고한 곳만).
  // 끝 칸은 시간 신고가 없는 곳까지 합쳐 전국에 같은 이름이 몇 곳인지다. 둘 이상이면 글에 동네나 전화 단서가 있어야 잇는다
  const table = hira.filter((h) => h.week?.some(Boolean)).map((h) => [h.n, h.sido, h.gu, h.dong || "", String(h.addr).replace(/^\S+\s/, ""), phone(h.tel, h.sido, h.gu), +(+h.x).toFixed(5), +(+h.y).toFixed(5), h.week, h.lunch, h.lunchSat, h.rec, h.recSat, h.sun, h.hol, loose.get(stem(h.n)).length]);
  fs.writeFileSync("data/timetable.json", JSON.stringify(table));
  const { cases, ...short } = find;
  console.log(short, cases.filter((_, i) => i % Math.ceil(cases.length / 14) === 0));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
