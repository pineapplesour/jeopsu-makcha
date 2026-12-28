// 병원별 공유 그림에 적을 값: 문 닫는 시각과 접수 마감이 10분 이상 벌어지는 평일 하루.
// build.mjs(페이지의 og:image)와 assets.py(그림 그리기)가 같은 목록을 쓴다. 직접 실행하면 목록을 JSON으로 낸다.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { planFor, DAY, hm } from "../src/line.js";

export function cardOf(c) {
  if (!c.week) return null;
  const plans = [1, 2, 3, 4, 5].map((d) => ({ d, ...planFor(c, d) })).filter((p) => p.state === "open");
  const p = plans.find((x) => x.call != null && x.close - x.call >= 10);
  if (!p) return null;
  const same = plans.length === 5 && plans.every((x) => x.close === p.close && x.call === p.call);
  return { id: `c-${createHash("sha1").update(c.slug).digest("hex").slice(0, 10)}`, n: c.n, day: same ? "평일" : `${DAY[p.d]}요일`, call: hm(p.call), close: hm(p.close) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { questions } = JSON.parse(fs.readFileSync("data/week.json", "utf8"));
  const cards = new Map();
  for (const q of questions) for (const c of q.clinics) { const k = cardOf(c); if (k) cards.set(k.id, { ...k, dept: q.dept }); }
  console.log(JSON.stringify([...cards.values()]));
}
