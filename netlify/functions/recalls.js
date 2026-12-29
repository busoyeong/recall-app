// netlify/functions/recalls.js

exports.handler = async function (event) {
  const keyword = (event.queryStringParameters?.q || "").trim();

  const KEYS = {
    chem: process.env.C24_CHEM_KEY || "1836N4Z4G4",
    overseas: process.env.C24_OVERSEAS_KEY || "GCFQXRWONB",
    industrial: process.env.C24_INDUSTRIAL_KEY || "U2KRDVNCXK",
    safetyKorea: process.env.SAFETY_KOREA_KEY || "1754ced6-6fca-4848-aa50-d572125348ed",
  };

  try {
    const skUrl = `https://www.safetykorea.kr/openapi/api/recall/recallList.json?AuthKey=${encodeURIComponent(
      KEYS.safetyKorea
    )}&conditionKey=model&conditionValue=${encodeURIComponent(keyword)}`;

    const c24Base = "https://www.consumer.go.kr/openapi/recall/contents/index.do";
    const urls = [
      `${c24Base}?serviceKey=${encodeURIComponent(KEYS.industrial)}&pageNo=1&cntPerPage=50`,
      `${c24Base}?serviceKey=${encodeURIComponent(KEYS.overseas)}&pageNo=1&cntPerPage=50`,
      `${c24Base}?serviceKey=${encodeURIComponent(KEYS.chem)}&pageNo=1&cntPerPage=50`,
    ];

    const responses = await Promise.allSettled([
      fetch(skUrl).then((r) => r.json()),
      ...urls.map((u) => fetch(u).then((r) => r.json())),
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
        safetyKorea: responses[0].status === "fulfilled" ? responses[0].value : null,
        consumer24: {
          industrial: responses[1].status === "fulfilled" ? responses[1].value : null,
          overseas: responses[2].status === "fulfilled" ? responses[2].value : null,
          chem: responses[3].status === "fulfilled" ? responses[3].value : null,
        },
      }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ ok: false, error: err.message }),
    };
  }
};
