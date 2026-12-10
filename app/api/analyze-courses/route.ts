import { google } from "@ai-sdk/google";
import { streamText } from "ai";

export async function POST(req: Request) {
  const { scopeTitle, summary } = await req.json();

  const prompt = `당신은 인천대학교 학사 데이터 분석 전문가입니다.
아래는 "${scopeTitle}" 범위의 2026학년도 2학기 개설 교과목 통계 요약입니다.
이 데이터를 바탕으로 마크다운(Markdown) 형식의 강의 현황 분석 리포트를 작성해 주세요.

[데이터 요약]
${JSON.stringify(summary, null, 2)}

[리포트 작성 가이드]
1. **핵심 요약 (Executive Summary)**: 총 강좌 수, 총 수강인원, 평균 수강률, 원어강의 비율을 중심으로 한눈에 들어오는 요약
2. **이수구분 및 수업유형 분석**: 전공/교양 비중, 수업방법 및 학점 구성 특징
3. **시간표 및 교수진 분포**: 요일별·시간대별 집중도 및 주요 교수진 강좌 분포
4. **시사점 및 수강 전략 제안**: 학생 또는 학사 운영 관점에서의 인사이트

간결하고 명확한 한국어 마크다운으로 작성하세요.`;

  const result = streamText({
    model: google("gemini-3.1-flash-lite-preview"),
    prompt,
  });

  return result.toTextStreamResponse();
}
