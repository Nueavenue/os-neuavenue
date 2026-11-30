# Docs → Sheets · Option 2 (현재 출력물)

영문 본문·캡처 해설: [docs-to-sheets-option2-guide.md](./docs-to-sheets-option2-guide.md)  
**붙여넣기 픽스처는 영문입니다.** 인풋/아웃풋 표: [docs-to-sheets-option2-en-io.md](./docs-to-sheets-option2-en-io.md)  
에이전트 영문 프롬프트: [AGENT-PROMPT-DOCS-TO-SHEETS-OPTION2.md](./AGENT-PROMPT-DOCS-TO-SHEETS-OPTION2.md)  
앱 안: ☰ Manual → Intro to App.neu → **Docs → Sheets · Option 2**

**캡처 플랜트:** `http://127.0.0.1:5173/` · os.neu **v1.0.36** · 2026-11-28

## 한 줄

Docs **본문(Markdown)** 을 읽고 **통합문서 1개** + 창 **아래** 탭(`요약` · `관광지 비교표` · `권고`)을 만듭니다. 홈 프롬프트에 붙여넣고 Enter 하는 길은 **Option 1 / Writer** 입니다.

## 하지 말 것

- `?go=landing&openTarget=neuavenue.com` (회사 사이트 / daf.neu)
- 홈 **Command** 칸에 Jeju 픽스처를 넣고 Enter
- 왼쪽 레일 **X Sheets** (빈 격자). 툴바 **Sheets** 가 Option 2 입구입니다.

## 순서

1. `http://127.0.0.1:5173/` — 상단 **OS.neu v1.0.36**
2. **Hands** 또는 **app.neu → W Docs** 로 **편집기**를 연다 (홈 Docs 칩은 태그만)
3. Markdown 본문에 Jeju 픽스처를 붙인다 (`#` / `##` / 한라산 표)
4. **Tools → Sheets** (`data-ui="doc-to-sheets"`)
5. **What should become Sheets?** → **Option 2 · Current output**
6. Think **Display OK / Go**. 힌트 `Conversion success · 3 sheets · 1 tables`
7. 아래 탭을 눌러 확인: 요약 A1 `손님과 직원 동선` · 비교표 `한라산` 7열 · 권고 `렌터카를 사전 확정할 것`

단위 테스트(브라우저 없음): `npx vitest run src/engine/officeIr src/engine/sheetOutputAgent.test.ts src/engine/outputOutline.test.ts` → 16 PASS.
