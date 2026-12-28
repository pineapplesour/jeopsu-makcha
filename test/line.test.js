import test from "node:test";
import assert from "node:assert/strict";
import { planFor, arrive, lastLeave, hm } from "../src/line.js";
import { inRegion, norm, stem, phone, saysReception, lateBy, sameplace } from "../scripts/match.mjs";

const c = { week: [null, [540, 1110], [540, 1110], [540, 750], [540, 1110], [540, 1110], [540, 930]], lunch: [780, 840], lunchSat: null, rec: 1090, recSat: 910, sun: "전부 휴진", hol: "휴진" };

test("접수 막차와 나설 시각", () => {
  const p = planFor(c, 1);
  assert.deepEqual([p.open, p.close, p.call], [540, 1110, 1090]);
  assert.equal(hm(lastLeave(p, 20)), "17:50");
  assert.equal(arrive(p, 1090), "ok");
  assert.equal(arrive(p, 1091), "missed");
  assert.equal(arrive(p, 1110), "over");
  assert.equal(arrive(p, 800), "lunch");
  assert.equal(arrive(p, 500), "early");
});
test("일찍 끝나는 요일에는 진료 끝을 넘겨 접수하지 않고, 점심을 그리지 않는다", () => {
  const p = planFor(c, 3);
  assert.equal(p.call, 750);
  assert.equal(p.lunch, null);
});
test("하루만 늦게 여는 병원의 접수 마감은 늦은 날에 쓰지 않는다", () => {
  const night = { ...c, week: [null, [540, 1140], [540, 1260], [540, 1140], [540, 1140], [540, 1140], null], rec: 1140 };
  assert.equal(planFor(night, 1).call, 1140);
  assert.equal(planFor(night, 2).call, null);
  assert.equal(lastLeave(planFor(night, 2), 20), null);
});
test("일요일·공휴일: 신고된 말이 없으면 닫는다고 단정하지 않는다", () => {
  assert.equal(planFor(c, 0).state, "closed");
  assert.equal(planFor({ ...c, sun: null }, 0).state, "ask");
  assert.equal(planFor(c, 5, "새해 첫날").state, "closed");
  assert.equal(planFor({ ...c, hol: "오후 1시 이후 휴진" }, 5, "새해 첫날").state, "ask");
});
test("진료 끝나기 n분 전으로 신고한 접수 마감", () => assert.equal(planFor({ ...c, rec: { before: 30 } }, 1).call, 1080));
test("광주광역시와 경기 광주시를 섞지 않는다", () => {
  const gj = { name_ko: "광주광역시" }, seo = { name_ko: "서구" };
  assert.ok(inRegion({ sido: "전남광주", gu: "광주서구" }, seo, gj));
  assert.ok(!inRegion({ sido: "경기", gu: "광주시" }, gj, null));
  assert.ok(!inRegion({ sido: "대전", gu: "대전서구" }, seo, gj));
});
test("이름·전화 맞추기", () => {
  assert.equal(stem("노원삼성정형외과"), stem("노원 삼성정형외과의원"));
  assert.notEqual(norm("가나병원"), norm("가나의원"));
  assert.equal(phone(9518811, "서울"), "02-951-8811");
  assert.equal(phone(319518811, "경기"), "031-951-8811");
  assert.equal(sameplace([{ key: "주소", value: "없는로 12" }], { addr: "서울 노원구 동일로 1", tel: "" }), null);
});
test("AI가 접수 마감 시각을 말했는지, 말한 끝 시각이 막차보다 늦은지", () => {
  assert.ok(saysReception("오늘은 오후 5시 30분이 접수 마감입니다."));
  assert.ok(!saysReception("접수 마감은 바뀔 수 있으니 전화하세요."));
  assert.equal(lateBy([{ key: "평일", value: "~18:30", src: "평일 18:30까지" }], c).call, "18:10");
  assert.equal(lateBy([{ key: "평일", value: "~18:20", src: "" }], c), null); // 신고된 진료 끝과 다르면 세지 않는다
});
