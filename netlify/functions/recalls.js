// netlify/functions/recalls.js

exports.handler = async function (event) {
  const keyword = (event.queryStringParameters?.q || "").trim();

  // 환경변수에 넣어두고 쓰는 걸 권장하지만, 테스트용으로 바로 확인 가능하게 구성
  const KEYS = {
    chem: process.env.C24_CHEM_KEY || "1836N4Z4G4",
    overseas: process.env.C24_OVERSEAS_KEY || "GCFQXRWONB",
    industrial: process.env.C24_INDUSTRIAL_KEY || "U2KRDVNCXK",
    safetyKorea: process.env.SAFETY_KOREA_KEY || "1754ced6-6fca-4848-aa50-d572125348ed",
  };

  try {
    // 1. Safety Korea 리콜정보 오픈API 호출 (예시 엔드포인트)
    // ※ 실제 발급 메일에 적힌 요청 URL(인증번호/모델명 검색 파라미터)로 맞춰 조정
    const skUrl = `https://www.safetykorea.kr/openapi/api/recall/recallList.json?AuthKey=${encodeURIComponent(
      KEYS.safetyKorea
    )}&conditionKey=model&conditionValue=${encodeURIComponent(keyword)}`;

    // 2. 소비자24 리콜 3종 (공산품/해외/생활화학)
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
        safetyKorea: responses[0].status
