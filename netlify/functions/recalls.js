// netlify/functions/recalls.js

exports.handler = async function (event) {
  const keyword = (event.queryStringParameters?.q || "").trim();

  const KEYS = {
    safetyKorea: process.env.SAFETY_KOREA_KEY || "1754ced6-6fca-4848-aa50-d572125348ed",
  };

  const headers = { AuthKey: KEYS.safetyKorea };

  try {
    const skCertUrl = `https://www.safetykorea.kr/openapi/api/cert/certificationList.json?conditionKey=certNum&conditionValue=${encodeURIComponent(keyword)}`;
    const skRecallUrl = `https://www.safetykorea.kr/openapi/api/recall/recallList.json?conditionKey=certNum&conditionValue=${encodeURIComponent(keyword)}`;

    const [certRes, recallRes] = await Promise.all([
      fetch(skCertUrl, { headers }).then((r) => r.json()),
      fetch(skRecallUrl, { headers }).then((r) => r.json()),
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
        certList: certRes?.resultData || [],
        recallList: recallRes?.resultData || [],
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
