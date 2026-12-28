// 병원 한 곳의 페이지: 오늘 막차를 지금 시각으로 바꾸고, 나설 시각을 달력 알림으로 저장하거나 가족에게 보낸다.
import { HOLIDAYS, planFor, lastLeave, hm, DAY } from "./line.js";

const c = JSON.parse(document.querySelector("#c").textContent);
const sel = document.querySelector("#travel");
const big = document.querySelector("#big");
const cal = document.querySelector("#cal");
const day = (i) => {
  const d = new Date(Date.now() + 9 * 36e5 + i * 864e5);
  const date = d.toISOString().slice(0, 10);
  return { date, day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes(), holiday: HOLIDAYS[date] || null };
};
try { sel.value = JSON.parse(localStorage.getItem("travel")) ?? 20; } catch { /* 기본 20분 */ }

let next = null;
function draw() {
  const travel = Number(sel.value);
  next = null;
  for (let i = 0; i < 8 && !next; i++) {
    const t = day(i);
    const l = lastLeave(planFor(c, t.day, t.holiday), travel);
    if (l != null && (i > 0 || l >= t.min)) next = { ...t, i, l };
  }
  big.innerHTML = next
    ? `<span>${next.i === 0 ? "오늘" : next.i === 1 ? "내일" : `${+next.date.slice(5, 7)}월 ${+next.date.slice(8)}일(${DAY[next.day]})`} 늦어도</span><b>${hm(next.l)}</b><span>엔 나서야 접수돼요</span>`
    : `<span>접수 마감이 신고돼 있지 않아요. 나서기 전에</span><b class="q">전화</b>`;
  cal.hidden = !next;
  document.querySelectorAll("[data-day]").forEach((e) => e.classList.toggle("today", Number(e.dataset.day) === day(0).day));
}
sel.onchange = () => { try { localStorage.setItem("travel", sel.value); } catch { /* 저장 못 해도 계산은 한다 */ } draw(); };
cal.onclick = () => {
  const d = next.date.replace(/-/g, "");
  const t = (m) => `${d}T${hm(m).replace(":", "")}00`;
  const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//jeopsu-makcha//KO", "BEGIN:VEVENT", `UID:${d}-${encodeURIComponent(c.slug)}@jeopsu-makcha`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;TZID=Asia/Seoul:${t(next.l)}`, `DTEND;TZID=Asia/Seoul:${t(next.l + Number(sel.value))}`, `SUMMARY:${c.n} 접수 막차 - 지금 나서기`, `DESCRIPTION:접수 마감 ${hm(next.l + Number(sel.value))} (심평원 신고 시간). 전화 ${c.tel}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT10M", "DESCRIPTION:10분 뒤에 나서야 접수돼요", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  a.download = "접수막차.ics";
  a.click();
};
// 휴대폰은 공유 창을, 공유 창이 없는 브라우저는 복사를 쓴다. 가는 시간은 받는 사람마다 다르므로 접수 마감을 함께 적는다.
const send = document.querySelector("#send");
send.onclick = async () => {
  const when = next && `${next.i === 0 ? "오늘" : `${+next.date.slice(5, 7)}월 ${+next.date.slice(8)}일`} 접수는 ${hm(next.l + Number(sel.value))}에 끝나요. 가는 데 ${sel.value}분이면 늦어도 ${hm(next.l)}엔 나서야 해요.`;
  const text = `${c.n} ${when || `접수 마감은 전화로 확인하세요.${c.tel ? ` ${c.tel}` : ""}`}`;
  const url = document.querySelector("link[rel=canonical]").href;
  try {
    if (navigator.share) return await navigator.share({ title: `${c.n} 접수 막차`, text, url });
    await navigator.clipboard.writeText(`${text}\n${url}`);
    send.textContent = "복사했어요";
  } catch (e) {
    if (e.name !== "AbortError") send.textContent = "복사하지 못했어요";
  }
  setTimeout(() => { send.textContent = "보내기"; }, 2500);
};
draw();
