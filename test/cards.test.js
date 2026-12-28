import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cardOf } from "../scripts/cards.mjs";

const week = (o, c) => [null, [o, c], [o, c], [o, c], [o, c], [o, c], null];
test("접수가 먼저 끝나는 병원만 자기 공유 그림을 가진다", () => {
  const c = { slug: "a-seoul", n: "가병원", week: week(540, 1320), rec: 1290 };
  assert.deepEqual({ ...cardOf(c), id: 0 }, { id: 0, n: "가병원", day: "평일", call: "21:30", close: "22:00" });
  assert.equal(cardOf({ ...c, rec: 1320 }), null);
  assert.equal(cardOf({ ...c, rec: null }), null);
});
test("이번 주 병원 그림이 빠짐없이, 남는 것 없이 있다", () => {
  const { questions } = JSON.parse(fs.readFileSync("data/week.json", "utf8"));
  const want = new Set(questions.flatMap((q) => q.clinics.map((c) => cardOf(c)?.id)).filter(Boolean));
  const have = new Set(fs.readdirSync("public/og").filter((f) => f.startsWith("c-")).map((f) => f.slice(0, -4)));
  assert.deepEqual([...want].filter((x) => !have.has(x)), []);
  assert.deepEqual([...have].filter((x) => !want.has(x)), []);
});
