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

  const isCertNum = /^(HU|SU|HH|SH|CB|YU|ZU|XU|R-)/i.test(keyword);

  async function fetchJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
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
    // Safety Korea 공식 파라미터는 conditionKey=certNum 또는 model (또는 productName)
    const key = isCertNum ? "certNum" : "model";

    const [certRes, recallRes] = await Promise.all([
      fetchJson(`https://www.safetykorea.kr/openapi/api/cert/certificationList.json?conditionKey=${key}&conditionValue=${encodeURIComponent(keyword)}`),
      fetchJson(`https://www.safetykorea.kr/openapi/api/recall/recallList.json?conditionKey=${key}&conditionValue=${encodeURIComponent(keyword)}`),
    ]);

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({
        ok: true,
        query: keyword,
        searchType: key,
        certList: Array.isArray(certRes?.resultData) ? certRes.resultData : [],
        recallList: Array.isArray(recallRes?.resultData) ? recallRes.resultData : [],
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
