// netlify/functions/recalls.js

const API_ENDPOINT = "https://www.safetykorea.kr/openapi/api/recall/recallList.json";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

/**
 * 공백, 하이픈, 대소문자 무시 정규화
 */
function normalizeText(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[\s\-_]/g, "").toLowerCase();
}

/**
 * KC 인증번호 패턴 추정 (예: HH072173-25007, SU10123-24001 등)
 */
function isCertNumberPattern(query) {
  const cleaned = query.replace(/\s+/g, "").toUpperCase();
  return /^[A-Z]{2,3}\d{4,6}-?\d{4,6}$/.test(cleaned);
}

/**
 * Safety Korea 오픈API 단일 호출
 */
async function fetchSafetyKorea({ apiKey, conditionKey, conditionValue, page = 1, rows = 100 }) {
  const params = new URLSearchParams();
  params.set("serviceKey", apiKey);
  params.set("page", String(page));
  params.set("rows", String(rows));

  if (conditionKey && conditionValue) {
    params.set("conditionKey", conditionKey);
    params.set("conditionValue", conditionValue);
  }

  const url = `${API_ENDPOINT}?${params.toString()}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "RecallIpnikka/1.0",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Safety Korea API 응답 오류 (HTTP ${response.status})`);
    }

    const data = await response.json();

    // API 응답 구조에 따른 resultData 추출
    if (Array.isArray(data?.resultData)) {
      return data.resultData;
    }
    if (Array.isArray(data?.items)) {
      return data.items;
    }
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * 검색 대상 5개 필드 기준 부분 일치 검사 (공백/하이픈/대소문자 무시)
 */
function matchesQuery(item, normalizedQuery) {
  if (!normalizedQuery) return true;

  const targets = [
    item.recallProductName,
    item.recallModelName,
    item.recallBrandName,
    item.recallCmpnyName,
    item.certNum,
  ];

  return targets.some((field) => normalizeText(field).includes(normalizedQuery));
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: CORS_HEADERS, body: "" };
  }

  const apiKey = process.env.SAFETY_KOREA_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        success: false,
        message: "서버 환경변수 SAFETY_KOREA_KEY가 설정되지 않았습니다.",
        items: [],
      }),
    };
  }

  const params = event.queryStringParameters || {};
  const rawQuery = (params.q || "").trim();
  const normalizedQuery = normalizeText(rawQuery);
  const mode = params.mode || "search"; // "search" | "recent"

  try {
    let rawResults = [];

    if (mode === "recent" || !rawQuery) {
      // 최근 공표 리콜 실시간 조회
      rawResults = await fetchSafetyKorea({ apiKey, page: 1, rows: 50 });
    } else if (isCertNumberPattern(rawQuery)) {
      // 1) 인증번호 형식이면 certNum 우선 조회 + 최신 목록 보조 조회
      const [byCert, byProduct] = await Promise.allSettled([
        fetchSafetyKorea({ apiKey, conditionKey: "certNum", conditionValue: rawQuery, rows: 100 }),
        fetchSafetyKorea({ apiKey, conditionKey: "productName", conditionValue: rawQuery, rows: 100 }),
      ]);
      if (byCert.status === "fulfilled") rawResults.push(...byCert.value);
      if (byProduct.status === "fulfilled") rawResults.push(...byProduct.value);
    } else {
      // 2) 일반 텍스트: 복수 조건 병렬 실시간 조회 (품목명, 모델명, 사업자명 등)
      const tasks = [
        fetchSafetyKorea({ apiKey, conditionKey: "productName", conditionValue: rawQuery, rows: 100 }),
        fetchSafetyKorea({ apiKey, conditionKey: "modelName", conditionValue: rawQuery, rows: 100 }),
        fetchSafetyKorea({ apiKey, conditionKey: "cmpnyName", conditionValue: rawQuery, rows: 100 }),
        fetchSafetyKorea({ apiKey, conditionKey: "brandName", conditionValue: rawQuery, rows: 100 }),
        fetchSafetyKorea({ apiKey, conditionKey: "certNum", conditionValue: rawQuery, rows: 100 }),
        // API의 conditionKey 필터가 엄격할 경우를 대비한 최신 200건 보완 조회
        fetchSafetyKorea({ apiKey, page: 1, rows: 100 }),
        fetchSafetyKorea({ apiKey, page: 2, rows: 100 }),
      ];

      const settled = await Promise.allSettled(tasks);
      for (const res of settled) {
        if (res.status === "fulfilled" && Array.isArray(res.value)) {
          rawResults.push(...res.value);
        }
      }
    }

    // recallUid 기준 중복 제거
    const uniqueMap = new Map();
    for (const item of rawResults) {
      if (!item || !item.recallUid) continue;
      if (!uniqueMap.has(item.recallUid)) {
        uniqueMap.set(item.recallUid, item);
      }
    }

    let items = Array.from(uniqueMap.values());

    // 검색어가 있을 경우 5개 필드(공백/하이픈/대소문자 무시) 부분 일치 필터링
    if (normalizedQuery && mode !== "recent") {
      items = items.filter((item) => matchesQuery(item, normalizedQuery));
    }

    // 최신 공표일(publishDate) 순 내림차순 정렬
    items.sort((a, b) => {
      const dateA = String(a.publishDate || "00000000").replace(/\D/g, "");
      const dateB = String(b.publishDate || "00000000").replace(/\D/g, "");
      return dateB.localeCompare(dateA);
    });

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        success: true,
        query: rawQuery,
        total: items.length,
        fetchedAt: new Date().toISOString(),
        items,
      }),
    };
  } catch (error) {
    return {
      statusCode: 502,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        success: false,
        message: error.name === "AbortError"
          ? "Safety Korea API 응답 시간이 초과되었습니다."
          : `조회 중 오류가 발생했습니다: ${error.message}`,
        items: [],
      }),
    };
  }
};
