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

  try {
    // 인증번호(certNum) 조회와 모델명(model) 조회를 동시에 실행
    const urls = [
      `https://www.safetykorea.kr/openapi/api/cert/certificationList.json?conditionKey=certNum&conditionValue=${encodeURIComponent(keyword)}`,
      `https://www.safetykorea.kr/openapi/api/cert/certificationList.json?conditionKey=model&conditionValue=${encodeURIComponent(keyword)}`,
      `https://www.safetykorea.kr/openapi/api/recall/recallList.json?conditionKey=certNum&conditionValue=${encodeURIComponent(keyword)}`,
      `https://www.safetykorea.kr/openapi/api/recall/recallList.json?conditionKey=model&conditionValue=${encodeURIComponent(keyword)}`,
    ];

    const results = await Promise.allSettled(
      urls.map((u) => fetch(u, { headers }).then((r) => r.json()))
    );

    const getData = (res) =>
      res.status === "fulfilled" && Array.isArray(res.value?.resultData)
        ? res.value.resultData
        : [];

    // 중복 제거 (certUid / recallUid 기준)
    const certMap = new Map();
    [...getData(results[0]), ...getData(results[1])].forEach((item) => {
      if (item?.certUid) certMap.set(item.certUid, item);
    });

    const recallMap = new Map();
    [...getData(results[2]), ...getData(results[3])].forEach((item) => {
      if (item?.recallUid) recallMap.set(item.recallUid, item);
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
        certList: Array.from(certMap.values()),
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
