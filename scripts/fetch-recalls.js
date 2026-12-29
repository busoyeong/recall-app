// scripts/fetch-recalls.js
const fs = require("fs");
const { execFileSync } = require("child_process");

const AUTH_KEY = process.env.SAFETY_KOREA_KEY || "1754ced6-6fca-4848-aa50-d572125348ed";
const BASE_URL = "https://www.safetykorea.kr/openapi/api/recall/recallList.json";

// 리콜 검색이 잦은 주요 키워드로 전체 수집 (중복은 recallUid로 자동 제거)
const KEYWORDS = [
  "전기", "충전기", "어댑터", "배터리", "보조배터리", "멀티탭", "콘센트",
  "히터", "난로", "장판", "온열", "드라이기", "청소기", "가습기", "선풍기",
  "에어프라이어", "포트", "다리미", "램프", "조명", "완구", "장난감", "유모차",
  "카시트", "아기", "자전거", "킥보드", "헬멧", "의자", "침대", "마스크", "세제"
];

function fetchByKeyword(keyword) {
  const url = `${BASE_URL}?conditionKey=recallProductName&conditionValue=${encodeURIComponent(keyword)}`;
  try {
    const out = execFileSync(
      "curl",
      ["-s", "-H", `AuthKey: ${AUTH_KEY}`, "--max-time", "20", url],
      { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 }
    );
    const json = JSON.parse(out);
    if (json.resultCode === "2000" && Array.isArray(json.resultData)) {
      return json.resultData;
    }
    return [];
  } catch (e) {
    console.log(`[실패] 키워드 "${keyword}":`, e.message);
    return [];
  }
}

(async () => {
  const map = new Map();

  for (const kw of KEYWORDS) {
    const list = fetchByKeyword(kw);
    console.log(`[수집] "${kw}": ${list.length}건`);
    for (const item of list) {
      if (item && item.recallUid && !map.has(item.recallUid)) {
        map.set(item.recallUid, item);
      }
    }
  }

  const items = Array.from(map.values());
  const db = {
    updatedAt: new Date().toISOString(),
    count: items.length,
    items
  };

  fs.writeFileSync("recalls-db.json", JSON.stringify(db, null, 2), "utf8");
  console.log(`저장 완료: 총 ${items.length}건 → recalls-db.json`);
})();
