import { google } from "@ai-sdk/google";
import { streamText } from "ai";

export async function POST(req: Request) {
  const { courses } = await req.json();

  const prompt = `당신은 인천대학교 수강신청 및 교과목 비교 전문 어드바이저입니다.
아래는 학생이 비교를 요청한 ${courses.length}개의 2026학년도 2학기 개설 교과목 정보입니다.

[비교 대상 교과목]
${JSON.stringify(courses, null, 2)}

[비교 분석 가이드]
1. 한눈에 보는 핵심 차이점: 이수구분, 학점, 수강/정원 경쟁률, 시간표, 원어강의 여부 비교
2. 수강 난이도 및 시간표 효율성: 시간대, 정원 대비 수강인원(인기도/여석) 관점의 특징
3. 추천 선택 가이드: 어떤 성향이나 목표를 가진 학생에게 어떤 과목이 더 적합한지 구체적으로 제안

마크다운 기호(#, **, * 등)는 사용하지 말고, 일반 사용자가 바로 읽기 편한 깔끔한 한국어 문장과 줄바꿈, 번호/기호(•)로 작성하세요.`;

  const result = streamText({
    model: google("gemini-3.1-flash-lite-preview"),
    prompt,
  });

  return result.toTextStreamResponse();
}
