// netlify/functions/recalls.js

exports.handler = async function (event) {
  const keyword = (event.queryStringParameters?.q || "").trim();

  const KEYS = {
    safetyKorea: process.env.SAFETY_KOREA_KEY || "1754ced6-6fca-4848-aa50-d572125348ed",
  };

  const headers = { AuthKey: KEYS.safetyKorea };

  if (!keyword) {
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({ ok: true, query: "", certList: [], recallList: [] }),
    };
  }

  // 영문, 숫자, 한글만 남기고 소문자로 변환 (하이픈, 공백 무시하고 유연하게 검색)
  const norm = (str) => String(str || "").toLowerCase().replace(/[^a-z0-9가-힣]/g, "");
  const normQuery = norm(keyword);

  async function fetchJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  try {
    // 1. 인증번호 조회 (정확 매칭용)
    const certUrl = `https://www.safetykorea.kr/openapi/api/cert/certificationList.json?conditionKey=certNum&conditionValue=${encodeURIComponent(keyword)}`;
    // 2. 리콜 목록 전체(최근 500건)를 가져와서 우리 서버가 직접 모델명/인증번호/제품명/브랜드 전체 검색
    const recallAllUrl = `https://www.safetykorea.kr/openapi/api/recall/recallList.json?pageSize=500&page=1`;
    // 3. 혹시 500건 밖에 있을 오래된 인증번호 리콜 대비용 직통 조회
    const recallDirectUrl = `https://www.safetykorea.kr/openapi/api/recall/recallList.json?conditionKey=certNum&conditionValue=${encodeURIComponent(keyword)}`;

    const [certRes, recallAllRes, recallDirectRes] = await Promise.all([
      fetchJson(certUrl),
      fetchJson(recallAllUrl),
      fetchJson(recallDirectUrl),
    ]);

    const certList = Array.isArray(certRes?.resultData) ? certRes.resultData : [];

    // 리콜 데이터 합치기 & 중복 제거
    const recallMap = new Map();
    const allRecalls = Array.isArray(recallAllRes?.resultData) ? recallAllRes.resultData : [];
    const directRecalls = Array.isArray(recallDirectRes?.resultData) ? recallDirectRes.resultData : [];

    // 직통 조회 결과는 무조건 포함
    directRecalls.forEach((item) => {
      if (item?.recallUid) recallMap.set(item.recallUid, item);
    });

    // 최근 리콜 목록에서 모델명, 인증번호, 제품명, 브랜드, 사업자명 어디에든 검색어가 들어가면 포함
    allRecalls.forEach((item) => {
      if (!item?.recallUid) return;
      const targetText = norm([
        item.recallModelName,
        item.certNum,
        item.recallProductName,
        item.recallBrandName,
        item.recallCmpnyName,
        item.productItemName,
        item.barcodeNum,
      ].join(" "));

      if (targetText.includes(normQuery)) {
        recallMap.set(item.recallUid, item);
      }
    });

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({
        ok: true,
        query: keyword,
        certList,
        recallList: Array.from(recallMap.values()),
      }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ok: false, error: err.message }),
    };
  }
};
