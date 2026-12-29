// scripts/fetch-recalls.js
const https = require("https");

const AUTH_KEY = process.env.SAFETY_KOREA_KEY || "1754ced6-6fca-4848-aa50-d572125348ed";
const URL = "https://www.safetykorea.kr/openapi/api/recall/recallList.json?page=1&pageSize=10";

// 1. 일반 Node fetch (에러 원인 cause 출력)
async function testFetch() {
  try {
    const res = await fetch(URL, { headers: { AuthKey: AUTH_KEY } });
    const text = await res.text();
    console.log("[fetch 성공] HTTP", res.status, text.slice(0, 300));
  } catch (e) {
    console.log("[fetch 실패]", e.message, "| cause:", e.cause?.code || e.cause?.message || e.cause);
  }
}

// 2. SSL 검증 우회 https 요청
function testHttpsNoVerify() {
  return new Promise((resolve) => {
    const req = https.get(
      URL,
      { headers: { AuthKey: AUTH_KEY }, rejectUnauthorized: false, timeout: 10000 },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          console.log("[https(SSL우회) 성공] HTTP", res.statusCode, data.slice(0, 300));
          resolve();
        });
      }
    );
    req.on("error", (e) => {
      console.log("[https(SSL우회) 실패]", e.code || e.message);
      resolve();
    });
    req.on("timeout", () => {
      console.log("[https(SSL우회) 타임아웃]");
      req.destroy();
      resolve();
    });
  });
}

(async () => {
  await testFetch();
  await testHttpsNoVerify();
})();
