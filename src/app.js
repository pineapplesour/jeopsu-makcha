// 브라우저: 지금 시각으로 시간표를 다시 그리고, 고른 조건·단골역을 기억한다.
import { board, row, esc } from "./board.js";
import { findClinics } from "./paste.js";
import { HOLIDAYS, planFor, lastLeave, hm, DAY } from "./line.js";

const $ = (s, el = document) => el.querySelector(s);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장을 막은 브라우저에서도 시간표는 쓴다 */ } };

// 어느 나라에서 열어도 한국 시각으로 본다
function kst(offset = 0) {
  const d = new Date(Date.now() + 9 * 36e5 + offset * 864e5);
  const date = d.toISOString().slice(0, 10);
  return { date, day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes(), holiday: HOLIDAYS[date] || null };
}

const form = $("#ask");
const out = $("#board");
const status = $("#status");
let q = JSON.parse($("#q").textContent);
let travel = read("travel", 20);
let picked = null; // 직접 고른 나설 시각(분). null이면 지금
let offset = 0;
let regions = null;

const ctx = () => {
  const t = kst(offset);
  const leave = picked ?? (offset ? 1020 : t.min);
  return { day: t.day, holiday: t.holiday, leave, travel, base: `/${q.dept}/${q.region}/`, slug: q.slug, saved: read("saved", []).map((s) => s.slug) };
};

function draw() {
  const c = ctx();
  const opened = $("details", out)?.open;
  out.innerHTML = board(q, c);
  if (opened) $("details", out).open = true;
  form.time.value = c.leave;
  form.time.setAttribute("aria-valuetext", hm(c.leave));
  $("#clock").textContent = hm(c.leave);
  form.travel.value = String(travel);
  form.when.value = String(offset);
  $(".from").hidden = Boolean(q.pasted); // 붙여 넣은 글에는 GenRank.com 질문 출처를 달지 않는다
  $("#now").hidden = picked == null && !offset;
  mine();
}

// 단골역: 담아 둔 병원의 오늘 막차를 첫 화면 맨 위에 둔다
function mine() {
  const box = $("#mine");
  const saved = read("saved", []);
  box.hidden = !saved.length;
  if (!saved.length) return;
  const t = kst();
  box.innerHTML = `<h2>내 단골역 오늘 막차</h2><ul>${saved
    .map((s) => {
      const p = planFor(s, t.day, t.holiday);
      const l = lastLeave(p, travel);
      const say = l == null ? (p.state === "closed" ? "오늘 휴진" : "전화로 확인") : l < t.min ? "막차 떠남" : `${hm(l)}엔 나서기`;
      return `<li><a href="${esc(s.href)}">${esc(s.n)}</a><b>${say}</b></li>`;
    })
    .join("")}</ul>`;
}

function say(text, retry) {
  status.hidden = !text;
  status.innerHTML = text ? `${text}${retry ? ' <button type="button" id="retry">다시 불러오기</button>' : ""}` : "";
  if (retry) $("#retry").onclick = retry;
}

// 붙여 넣은 AI 답: 전국 시간표를 처음 한 번만 받아 글 속 병원을 찾는다
const paste = $("#paste");
let table = null;
let before = null;
async function readPaste() {
  const text = $("textarea", paste).value.trim();
  if (text.length < 4) return say("AI가 병원을 알려 준 글을 먼저 붙여 넣어 주세요.");
  const btn = $("#read");
  btn.disabled = true;
  btn.textContent = "병원 이름을 찾고 있어요";
  try {
    if (!table) {
      const res = await fetch("/data/timetable.json", { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(String(res.status));
      table = await res.json();
    }
    const { found, unsure } = findClinics(text, table, [...form.region.options].map((o) => [o.text, o.parentElement.label]));
    before ??= q;
    q = { ...before, clinics: found, rest: [], pasted: true };
    form.region.disabled = form.dept.disabled = true;
    $("#undo").hidden = false;
    say(unsure.length ? `이름만으로는 어느 병원인지 정하지 못했어요: ${esc(unsure.slice(0, 6).join(", "))}${unsure.length > 6 ? ` 외 ${unsure.length - 6}곳` : ""}. 동네나 전화번호가 적힌 부분까지 붙이면 찾을 수 있어요.` : "");
    draw();
    out.scrollIntoView({ block: "start" });
  } catch {
    say("전국 시간표를 불러오지 못했어요. 인터넷을 확인해 주세요.", readPaste);
  } finally {
    btn.disabled = false;
    btn.textContent = "접수 막차 보기";
  }
}
$("#read").onclick = readPaste;
$("#undo").onclick = () => {
  if (before) q = before;
  before = null;
  form.region.disabled = form.dept.disabled = false;
  $("#undo").hidden = true;
  say("");
  draw();
};

async function load(dept, region) {
  const slow = setTimeout(() => say("연결이 느려요. 시간표를 계속 불러오고 있어요."), 2500);
  out.setAttribute("aria-busy", "true");
  try {
    const res = await fetch(`/data/${dept}/${region}.json`, { signal: AbortSignal.timeout(15000) });
    if (res.status === 404) return say("이 동네에는 이 진료과의 AI 답이 없어요. 다른 진료과를 골라 주세요.");
    if (!res.ok) throw new Error(String(res.status));
    q = await res.json();
    say("");
    write("last", { dept, region });
    if (location.pathname !== "/") history.replaceState(null, "", `/${dept}/${region}/`);
    document.title = `${q.place} ${form.dept.selectedOptions[0].text} 접수 막차 | 몇 시에 나서야 접수될까`;
    for (const a of document.querySelectorAll("[data-q]")) { a.href = `https://www.genrank.com/ko-kr/q/${q.slug}`; a.textContent = `“${q.text}”`; }
    draw();
  } catch {
    form.region.value = q.region;
    form.dept.value = q.dept;
    limit();
    say(navigator.onLine === false ? "인터넷이 끊겼어요. 아래는 마지막으로 불러온 시간표예요." : "시간표를 불러오지 못했어요. 아래는 앞서 고른 곳의 시간표예요.", () => load(dept, region));
  } finally {
    clearTimeout(slow);
    out.removeAttribute("aria-busy");
  }
}

// 고른 동네에 없는 진료과는 고를 수 없게 한다
function limit() {
  const has = form.region.selectedOptions[0].dataset.d.split(" ");
  for (const o of form.dept.options) o.disabled = !has.includes(o.value);
  if (form.dept.selectedOptions[0].disabled) form.dept.value = has[0];
}

form.addEventListener("submit", (e) => e.preventDefault());
form.addEventListener("change", (e) => {
  const f = e.target.name;
  if (f === "region" || f === "dept") { limit(); return load(form.dept.value, form.region.value); }
  if (f === "travel") write("travel", (travel = Number(form.travel.value)));
  if (f === "when") { offset = Number(form.when.value); picked = null; }
  draw();
});
form.time.addEventListener("input", () => { picked = Number(form.time.value); draw(); });
$("#now").onclick = () => { picked = null; offset = 0; draw(); };

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-save]");
  if (!b) return;
  const saved = read("saved", []);
  const slug = b.dataset.save;
  const c = q.clinics.find((x) => x.slug === slug);
  const i = saved.findIndex((s) => s.slug === slug);
  if (i >= 0) saved.splice(i, 1);
  else if (c) saved.push({ slug, n: c.n, href: `/${q.dept}/${q.region}/${encodeURIComponent(slug)}/`, week: c.week, lunch: c.lunch, lunchSat: c.lunchSat, rec: c.rec, recSat: c.recSat, sun: c.sun, hol: c.hol });
  write("saved", saved);
  draw();
});

for (let i = 0; i < 7; i++) {
  const t = kst(i);
  form.when.add(new Option(i === 0 ? "오늘" : i === 1 ? "내일" : `${+t.date.slice(5, 7)}월 ${+t.date.slice(8)}일 ${DAY[t.day]}`, i));
}
form.when.options[0].remove(); // 자바스크립트 없이 보일 때만 쓰는 첫 칸
const last = read("last", null);
if (location.pathname === "/" && last && (last.dept !== q.dept || last.region !== q.region) && form.region.querySelector(`[value="${last.region}"]`)) {
  form.region.value = last.region;
  form.dept.value = last.dept;
  limit();
  load(form.dept.value, last.region);
} else limit();
draw();
setInterval(() => picked == null && !offset && draw(), 60000);
