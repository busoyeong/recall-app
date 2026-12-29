// netlify/functions/recalls.js (응답 원문 확인용)

exports.handler = async function (event) {
  const keyword = (event.queryStringParameters?.q || "").trim();

  const KEYS = {
    chem: process.env.C24_CHEM_KEY || "1836N4Z4G4",
    overseas: process.env.C24_OVERSEAS_KEY || "GCFQXRWONB",
    industrial: process.env.C24_INDUSTRIAL_KEY || "U2KRDVNCXK",
    safetyKorea: process.env.SAFETY_KOREA_KEY || "1754ced6-6fca-4848-aa50-d572125348ed",
  };

  async function safeFetch(url, headers = {}) {
    try {
      const res = await fetch(url, { headers });
      const text = await res.text();
      return {
        status: res.status,
        preview: text.slice(0, 500),
      };
    } catch (e) {
      return { error: e.message };
    }
  }

  // 1. Safety Korea: 헤더에 AuthKey를 넣는 방식 테스트
  const skCertUrl = `https://www.safetykorea.kr/openapi/api/cert/certificationList.json?conditionKey=certNum&conditionValue=${encodeURIComponent(keyword)}`;
  const skRecallUrl = `https://www.safetykorea.kr/openapi/api/recall/recallList.json?conditionKey=model&conditionValue=${encodeURIComponent(keyword)}`;

  // 2. 소비자24 3종: 응답 원문(XML/HTML/JSON) 확인
  const c24Base = "https://www.consumer.go.kr/openapi/recall/contents/index.do";
  const [skCert, skRecall, c24Ind, c24Over, c24Chem] = await Promise.all([
    safeFetch(skCertUrl, { AuthKey: KEYS.safetyKorea }),
    safeFetch(skRecallUrl, { AuthKey: KEYS.safetyKorea }),
    safeFetch(`${c24Base}?serviceKey=${encodeURIComponent(KEYS.industrial)}&pageNo=1&cntPerPage=5`),
    safeFetch(`${c24Base}?serviceKey=${encodeURIComponent(KEYS.overseas)}&pageNo=1&cntPerPage=5`),
    safeFetch(`${c24Base}?serviceKey=${encodeURIComponent(KEYS.chem)}&pageNo=1&cntPerPage=5`),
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
      skCert,
      skRecall,
      consumer24: {
        industrial: c24Ind,
        overseas: c24Over,
        chem: c24Chem,
      },
    }),
  };
};
