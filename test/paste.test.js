import test from "node:test";
import assert from "node:assert/strict";
import { findClinics } from "../src/paste.js";

const row = (n, sido, gu, dong, addr, tel, same) => [n, sido, gu, dong, addr, tel, 127, 37, [null, [540, 1080]], null, null, 1050, null, null, null, same];
const table = [
  row("하늘별소아청소년과의원", "서울", "노원구", "중계동", "노원구 한글비석로 263", "02-951-8811", 1),
  row("연세소아과의원", "서울", "마포구", "공덕동", "마포구 마포대로 1", "02-111-2222", 3),
  row("연세소아과의원", "부산", "부산해운대구", "좌동", "해운대구 좌동로 2", "051-111-2222", 3),
  row("램브란트치과의원", "경북", "구미시", "남성동", "구미시 산업로 3", "054-111-2222", 1),
];
const names = (t) => findClinics(t, table, [["노원", "서울"], ["둔산", "대전"]]).found.map((c) => c.dong);

test("답에 적힌 이름을 찾는다. '의원'을 뺀 이름도", () => {
  assert.deepEqual(names("노원에서는 **하늘별소아청소년과의원**이 밤 10시까지"), ["서울 중계동"]);
  assert.deepEqual(names("노원 하늘별소아청소년과, 밤 10시까지"), ["서울 중계동"]);
});
test("같은 이름이 여럿이면 동네나 전화로만 정한다", () => {
  assert.deepEqual(names("연세소아과의원(마포구 공덕동)"), ["서울 공덕동"]);
  assert.deepEqual(names("연세소아과의원 051-111-2222"), ["부산 좌동"]);
  assert.deepEqual(names("연세소아과의원이 좋아요"), []);
  assert.deepEqual(findClinics("연세소아과의원이 좋아요", table).unsure, ["연세소아과의원"]);
});
test("이름이 하나뿐이어도 글 속 동네와 시·도가 다르면 잇지 않는다", () => assert.deepEqual(names("둔산 램브란트치과의원"), []));
test("다른 이름 속에 든 이름은 찾지 않는다", () => assert.deepEqual(names("메세나연세소아과의원 마포구 공덕동"), []));
