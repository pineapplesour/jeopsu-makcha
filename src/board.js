// 막차 시간표 한 줄과 묶음을 그린다. 정적 페이지 생성(Node)과 브라우저가 같이 쓴다.
import { planFor, arrive, lastLeave, hm, DAY } from "./line.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const G = "https://www.genrank.com/ko-kr";
export const entityUrl = (slug) => `${G}/e/${encodeURIComponent(slug)}`;
export const questionUrl = (slug) => `${G}/q/${slug}`;
export const wayUrl = (c) => `https://map.kakao.com/link/to/${encodeURIComponent(c.n.replace(/,/g, " "))},${c.y},${c.x}`;
const SOUND = { ChatGPT: "티", Claude: "드", Gemini: "이" };
export const josa = (w, a, b) => (((SOUND[w] || w).slice(-1).charCodeAt(0) - 0xac00) % 28 > 0 ? a : b);

// 하루 노선도: 첫차(진료 시작) - 점심 - 접수 막차 - 진료 끝. now는 도착 시각(분) 또는 null
export function lineMap(plan, at = null) {
  if (plan.state !== "open") return "";
  const from = Math.min(plan.open, 540);
  const to = Math.max(plan.close, 1140);
  const x = (m) => +(((m - from) / (to - from)) * 100).toFixed(2);
  const callAt = plan.call ?? plan.close;
  const label = [
    `진료 ${hm(plan.open)}부터 ${hm(plan.close)}까지`,
    plan.call != null ? `접수 막차 ${hm(plan.call)}` : "접수 마감은 신고 없음",
    plan.lunch ? `점심 ${hm(plan.lunch[0])}부터 ${hm(plan.lunch[1])}까지` : "",
  ].filter(Boolean).join(", ");
  const same = plan.call != null && plan.close - plan.call < 5;
  return `<div class="map" role="img" aria-label="${label}">
<i class="rail" style="left:${x(plan.open)}%;right:${100 - x(callAt)}%"></i>${
    plan.call != null && !same ? `<i class="rail off" style="left:${x(plan.call)}%;right:${100 - x(plan.close)}%"></i>` : ""
  }${plan.lunch ? `<i class="gap" style="left:${x(plan.lunch[0])}%;right:${100 - x(plan.lunch[1])}%"></i><em class="lunch" style="left:${(x(plan.lunch[0]) + x(plan.lunch[1])) / 2}%">점심</em>` : ""}
<b class="stop" style="left:${x(plan.open)}%"></b><em class="s" style="left:${x(plan.open)}%">${hm(plan.open)}</em>${
    plan.call != null ? `<b class="stop last" style="left:${x(plan.call)}%"></b>` : ""
  }${same ? "" : `<b class="stop end" style="left:${x(plan.close)}%"></b>`}<em class="e" style="right:${100 - x(plan.close)}%">${
    plan.call == null ? `진료 끝 ${hm(plan.close)}` : same ? `접수·진료 끝 ${hm(plan.call)}` : `<strong>접수 ${hm(plan.call)}</strong> 진료 끝 ${hm(plan.close)}`
  }</em>${at != null && at >= from && at <= to ? `<u class="me" style="left:${x(at)}%"><span>도착</span></u>` : ""}</div>`;
}

const span = (m) => (m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}`);
const WORD = {
  ok: (p, at) => [`${span(p.call - at)} 남기고 접수`, "go"],
  lunch: (p) => [`점심시간이라 ${hm(p.lunch[1])}까지 기다려요`, "wait"],
  early: (p, at) => [`${hm(p.open)}에 열어요. ${span(p.open - at)} 일찍 도착`, "wait"],
  missed: (p, at) => [`문은 ${hm(p.close)}까지 열지만 접수는 도착 ${span(at - p.call)} 전에 끝나요`, "miss"],
  unsure: (p) => [`${hm(p.close)}까지 진료. 접수 마감은 신고에 없으니 전화로`, "ask"],
  over: () => ["진료가 끝난 뒤예요", "off"],
  closed: (p) => [p.why, "off"],
  ask: (p) => [p.why, "ask"],
  none: () => ["신고된 시간표가 없어요", "ask"],
};

export function saidLine(c, slug) {
  const s = c.said?.[0];
  if (!s) return "";
  return `<p class="said"><q>${esc(s.src)}</q><span>${esc(s.ai)}${josa(s.ai, "이", "가")} 말한 ${s.said}은 진료가 끝나는 시각이에요. ${esc(s.day)} 접수는 <strong>${s.call}</strong>에 먼저 끝나요. <a href="${questionUrl(slug)}">답 원문</a></span></p>`;
}

export function row(c, ctx) {
  const { day, holiday, leave, travel, base, slug, saved } = ctx;
  const plan = planFor(c, day, holiday);
  const at = leave + travel;
  const st = arrive(plan, at);
  const [word, tone] = WORD[st](plan, at);
  const last = lastLeave(plan, travel);
  const who = !c.slug ? "" : ` <a class="src" href="${entityUrl(c.slug)}">${c.ai.length === 1 ? `${esc(c.ai[0])}${josa(c.ai[0], "이", "가")}` : `AI ${c.ai.length}곳이`} 말함</a>`;
  const page = c.slug && c.week ? `${base}${encodeURIComponent(c.slug)}/` : null;
  const time = last != null ? `<b>${hm(Math.max(0, last))}</b><span>${st === "missed" || st === "over" ? "막차 떠남" : "엔 나서기"}</span>` : `<b class="q">${plan.state === "open" ? "전화" : plan.state === "closed" ? "휴진" : "전화"}</b><span>${plan.state === "open" ? "접수 확인" : plan.state === "closed" ? "오늘 운행 없음" : "여는지 확인"}</span>`;
  return `<li class="row ${tone}"><div class="t">${time}</div><div class="b">
<h3>${page ? `<a href="${page}">${esc(c.n)}</a>` : esc(c.n)} <small>${esc(c.dong)}</small></h3>
<p class="w">${word}${who}</p>${tone === "off" ? "" : lineMap(plan, at)}${saidLine(c, slug)}
<p class="act">${c.tel ? `<a class="btn" href="tel:${c.tel}">전화 ${c.tel}</a>` : ""}<a href="${wayUrl(c)}">길 찾기</a>${
    c.slug && c.week ? `<button type="button" data-save="${esc(c.slug)}" aria-pressed="${Boolean(saved?.includes(c.slug))}">${saved?.includes(c.slug) ? "담음" : "담기"}</button>` : ""
  }</p></div></li>`;
}

const ORDER = [
  ["go", ["ok", "lunch", "early"], "지금 나서면 접수돼요", "막차가 가까운 순서예요."],
  ["miss", ["missed"], "문은 열려 있지만 접수가 끝나요", "진료 끝 시각만 보고 가면 돌아서게 되는 곳이에요."],
  ["ask", ["unsure", "ask"], "전화하고 나서세요", "이날 접수가 언제 끝나는지 신고된 내용이 없어요."],
  ["off", ["over", "closed"], "이 시각엔 닫혀 있어요", ""],
];

export function groups(q, ctx) {
  const timed = q.clinics.filter((c) => c.week);
  const state = (c) => arrive(planFor(c, ctx.day, ctx.holiday), ctx.leave + ctx.travel);
  const key = (c) => { const p = planFor(c, ctx.day, ctx.holiday); return p.state === "open" ? (p.call ?? p.close) : 9999; };
  const list = ORDER.map(([id, sts, title, note]) => ({ id, title, note, items: timed.filter((c) => sts.includes(state(c))).sort((a, b) => key(a) - key(b)) }));
  const rest = q.rest.filter((c) => ["ok", "lunch", "early"].includes(state(c))).sort((a, b) => key(b) - key(a));
  return { list, rest, bare: q.clinics.filter((c) => !c.week) };
}

export function board(q, ctx) {
  const mine = Boolean(q.pasted);
  const { list, rest, bare } = groups(q, ctx);
  const n = Object.fromEntries(list.map((g) => [g.id, g.items.length]));
  const total = q.clinics.length;
  const when = `${ctx.holiday ? `${ctx.holiday}(${DAY[ctx.day]})` : `${DAY[ctx.day]}요일`} ${hm(ctx.leave)}에 나서 ${hm(Math.min(1439, ctx.leave + ctx.travel))}에 도착하면`;
  const head = total
    ? `<p class="sum"><span>${when}</span> <strong>${n.go ? `${n.go}곳은 접수돼요` : "접수가 확인되는 곳이 없어요"}</strong>${n.ask ? ` <strong class="soft">${n.ask}곳은 전화 먼저</strong>` : ""}${n.miss ? ` <strong class="bad">${n.miss}곳은 문만 열려 있어요</strong>` : ""}</p>`
    : `<p class="sum"><strong>${mine ? "붙여 넣은 글에서 시간을 신고한 병원을 찾지 못했어요" : "이번 주 AI 답의 병원 이름을 신고 목록에서 찾지 못했어요"}</strong> ${mine ? "병원 이름이 들어 있는 부분을 붙여 주세요." : "다른 동네나 진료과를 골라 주세요."}</p>`;
  const sect = (g) =>
    g.items.length ? `<section class="grp ${g.id}"><h2>${g.title} <i>${g.items.length}</i></h2>${g.note ? `<p class="note">${g.note}</p>` : ""}<ul class="rows">${g.items.map((c) => row(c, ctx)).join("")}</ul></section>` : "";
  const more = rest.length
    ? `<section class="grp rest"><h2>AI 답에 없던 곳 중 접수가 남은 곳 <i>${Math.min(4, rest.length)}</i></h2><p class="note">같은 동네에서 접수를 늦게까지 받는다고 신고한 병원이에요.</p><ul class="rows">${rest.slice(0, 4).map((c) => row(c, ctx)).join("")}</ul></section>`
    : "";
  const [go, miss, ask, off] = list;
  const phone = bare.length
    ? `<details class="grp bare"><summary><h2>시간표를 신고하지 않은 곳 <i>${bare.length}</i></h2></summary><p class="note">AI가 말했지만 심평원에 진료시간이 없어요. 막차를 지어내지 않고 전화번호만 적어요.</p><ul class="tel">${bare
        .map((c) => `<li><a href="${entityUrl(c.slug)}">${esc(c.n)}</a> <small>${esc(c.dong)}</small>${c.tel ? `<a class="num" href="tel:${c.tel}">${c.tel}</a>` : ""}</li>`)
        .join("")}</ul></details>`
    : "";
  return head + sect(go) + (go.items.length < 3 ? more : "") + sect(miss) + sect(ask) + (go.items.length < 3 ? "" : more) + sect(off) + phone;
}
