// scripts/fetch-recalls.js
const fs = require("fs");
const path = require("path");

const AUTH_KEY = process.env.SAFETY_KOREA_KEY || "1754ced6-6fca-4848-aa50-d572125348ed";
const MAX_PAGES = 15; // 페이지당 건수에 따라 수백~수천 건 수집
const OUT_FILE = path.join(__dirname, "..", "recalls-db.json");

async function fetchPage(page) {
  const url = `https://www.safetykorea.kr/openapi/api/recall/recallList.json?page=${page}&pageNo=${page}&pageSize=100&numOfRows=100`;
  const res = await fetch(url, { headers: { AuthKey: AUTH_KEY } });
  if (!res.ok) throw new Error(`HTTP ${res.status} at page ${page}`);
  const data = await res.json();
  return Array.isArray(data?.resultData) ? data.resultData : [];
}

async function main() {
  const map = new Map();
  let emptyCount = 0;

  for (let p = 1; p <= MAX_PAGES; p++) {
    try {
      const items = await fetchPage(p);
      console.log(`Page ${p}: ${items.length}건 수신`);
      if (items.length === 0) {
        emptyCount++;
        if (emptyCount >= 2) break;
        continue;
      }
      emptyCount = 0;

      let added = 0;
      for (const item of items) {
        const uid = item.recallUid;
        if (uid && !map.has(uid)) {
          map.set(uid, {
            uid,
            certNum: item.certNum || "",
            model: item.recallModelName || "",
            product: item.recallProductName || "",
            brand: item.recallBrandName || "",
            company: item.recallCmpnyName || "",
            tel: item.recallInqryTel || "",
            type: item.recallTypeName || "",
            date: item.publishDate || "",
            harm: item.harmDscr || "",
            action: item.publishActionDscr || "",
          });
          added++;
        }
      }
      // API가 page 파라미터를 무시하고 같은 데이터만 반복하면 즉시 중단
      if (p > 1 && added === 0) {
        console.log("중복 페이지 감지 → 수집 중단");
        break;
      }
    } catch (err) {
      console.error(`Page ${p} 실패:`, err.message);
      break;
    }
  }

  const list = Array.from(map.values()).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const payload = {
    updatedAt: new Date().toISOString(),
    count: list.length,
    items: list,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(payload), "utf-8");
  console.log(`저장 완료: ${list.length}건 → recalls-db.json`);
}

main();
