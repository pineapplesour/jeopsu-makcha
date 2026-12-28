// GenRank.com에서 이번 주 병원 질문의 AI 답을 받아 cache/에 저장한다. 같은 주 자료가 있으면 다시 부르지 않는다.
// 사용: GENRANK_API_KEY=... node scripts/fetch.mjs
import fs from "node:fs";

const BASE = "https://www.genrank.com/api/v2";
export const DEPTS = {
  "services-health-pediatrics": { path: "pediatrics", name: "소아과" },
  "services-health-ent": { path: "ent", name: "이비인후과" },
  "services-health-orthopedics": { path: "orthopedics", name: "정형외과" },
  "services-health-dermatology": { path: "dermatology", name: "피부과" },
  "services-health-ophthalmology": { path: "ophthalmology", name: "안과" },
  "services-health-obgyn": { path: "obgyn", name: "산부인과" },
  "services-health-dental": { path: "dental", name: "치과" },
  "services-health-oriental": { path: "oriental", name: "한의원" },
};

async function get(path, tries = 3) {
  const res = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${process.env.GENRANK_API_KEY}` },
    signal: AbortSignal.timeout(60000),
  });
  if (res.ok) return res.json();
  if ((res.status === 429 || res.status >= 500) && tries > 1) {
    const wait = Math.min(65, Number(res.headers.get("retry-after")) || 20);
    console.log(`${res.status}, ${wait}초 뒤 다시`);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return get(path, tries - 1);
  }
  throw new Error(`GenRank.com ${res.status} ${path.slice(0, 80)}`);
}

async function main() {
  if (!process.env.GENRANK_API_KEY) throw new Error("GENRANK_API_KEY가 없어요. 키 없이 화면만 만들려면 npm run build");
  fs.mkdirSync("cache", { recursive: true });
  const { regions } = await get("/regions?language=ko");
  const slugs = regions.flatMap((r) => (r.leaves || []).filter((l) => l.published && DEPTS[l.key]).map((l) => `${l.key}--${r.slug}`)).sort();
  // 첫 질문 하나로 이번 주가 바뀌었는지 먼저 본다
  const probe = await get(`/questions/results?language=ko&slugs=${slugs[0]}`);
  const week = probe.results[0].week_start;
  const file = `cache/answers-${week}.json`;
  if (fs.existsSync(file)) return console.log(`${week} 주 자료가 이미 있어요`);
  const results = [];
  for (let i = 0; i < slugs.length; i += 25) {
    const body = await get(`/questions/results?language=ko&slugs=${slugs.slice(i, i + 25).join(",")}`);
    results.push(...body.results);
  }
  fs.writeFileSync(file, JSON.stringify({ week, regions, results }));
  console.log(`${week} 주 질문 ${results.length}개를 저장했어요`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
