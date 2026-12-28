// 병원의 하루를 노선처럼 다룬다: 첫차(진료 시작) - 점심 - 접수 막차 - 종점(진료 끝).
// 화면(브라우저)과 정적 페이지 생성(Node)이 같은 규칙을 쓴다.

export const DAY = ["일", "월", "화", "수", "목", "금", "토"];
// 관공서 공휴일(2027년 상반기). 이날은 요일 시간표 대신 병원이 신고한 공휴일 안내를 따른다.
export const HOLIDAYS = {
  "2027-01-01": "새해 첫날",
  "2027-02-06": "설 연휴",
  "2027-02-07": "설날",
  "2027-02-08": "설 연휴",
  "2027-02-09": "설 대체공휴일",
  "2027-03-01": "삼일절",
};

export const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

const SHUT = /휴진|휴무|휴원|쉼|쉽니다|진료\s?없|안\s?함/;
const PARTLY = /시|부터|까지|오전|오후|격주|첫째|둘째|셋째|넷째|\d주/;
const allShut = (text) => Boolean(text) && SHUT.test(text) && !PARTLY.test(text);

// 접수 마감은 '평일' 한 칸으로 신고된다. 요일마다 끝나는 시각이 다른 병원(예: 화요일만 야간)에서는
// 그 값이 어느 요일 것인지 알 수 없으므로, 그날 진료 끝과 2시간 넘게 벌어지면 쓰지 않는다.
// 다른 평일이 그 값과 더 가깝게 끝나면(월 19시·화 21시에 접수 마감 19시) 늦게까지 여는 날에는 쓰지 않는다.
function lastCall(filed, close, others = []) {
  if (filed == null) return null;
  const at = typeof filed === "object" ? close - filed.before : filed;
  if (at > close) return close;
  if (typeof filed === "number" && others.some((o) => o < close && o >= at - 10)) return null;
  return close - at <= 120 ? at : null;
}

// c: 병원 자료, day: 0(일)~6(토), holiday: 공휴일 이름(없으면 null)
export function planFor(c, day, holiday = null) {
  if (!c.week) return { state: "none" };
  if (holiday) {
    if (allShut(c.hol)) return { state: "closed", why: `${holiday}, 공휴일 휴진으로 신고` };
    return { state: "ask", why: c.hol ? `공휴일 안내: ${c.hol}` : `${holiday}에 여는지 신고된 내용이 없어요` };
  }
  const span = c.week[day];
  if (!span) {
    if (day === 0 && !allShut(c.sun)) return { state: "ask", why: c.sun ? `일요일 안내: ${c.sun}` : "일요일에 여는지 신고된 내용이 없어요" };
    if (day === 0) return { state: "closed", why: "일요일 휴진으로 신고" };
    return { state: "closed", why: `${DAY[day]}요일 진료시간이 신고돼 있지 않아요` };
  }
  const [open, close] = span;
  const sat = day === 6;
  const call = day === 0 ? null : sat ? lastCall(c.recSat, close) : lastCall(c.rec, close, c.week.slice(1, 6).filter(Boolean).map((w) => w[1]));
  let lunch = day === 0 ? null : sat ? c.lunchSat : c.lunch;
  if (lunch && (lunch[0] <= open || lunch[1] >= close || lunch[1] - lunch[0] > 180)) lunch = null;
  return { state: "open", open, close, call, lunch };
}

// 도착 시각에 문 앞에서 생기는 일
export function arrive(plan, at) {
  if (plan.state !== "open") return plan.state;
  if (at < plan.open) return "early";
  if (at >= plan.close) return "over";
  if (plan.call != null && at > plan.call) return "missed"; // 문은 열려 있는데 접수는 끝남
  if (plan.lunch && at >= plan.lunch[0] && at < plan.lunch[1]) return "lunch";
  return plan.call == null ? "unsure" : "ok";
}

// 늦어도 이 시각에는 나서야 한다. 접수 마감을 신고하지 않은 병원은 null(지어내지 않는다)
export const lastLeave = (plan, travel) => (plan.state === "open" && plan.call != null ? plan.call - travel : null);
