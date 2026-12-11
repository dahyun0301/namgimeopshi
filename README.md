# 남김없이

1인 가구를 위한 냉장고 재료 관리 + AI 레시피 플래너.  
유통기한이 임박한 재료를 먼저 써서 음식물 쓰레기를 줄이는 것을 목표로 합니다.

**배포 주소**: https://namgimeopshi.vercel.app

---

## 환경

| 항목 | 버전 |
|---|---|
| Node.js | 20 이상 (개발 환경: v24) |
| Next.js | 16 (App Router) |
| OpenAI SDK | 7 |

---

## 로컬 실행

### 1. 패키지 설치

```bash
npm install
```

### 2. 환경 변수 설정

프로젝트 루트에 `.env.local` 파일을 만들고 OpenAI API 키를 입력합니다.

```
OPENAI_API_KEY=sk-...
```

> API 키는 [OpenAI Platform](https://platform.openai.com/api-keys)에서 발급받을 수 있습니다.  
> 키는 서버(`/api/plan`)에서만 사용하며 클라이언트에 노출되지 않습니다.

### 3. 개발 서버 실행

```bash
npm run dev
```

브라우저에서 http://localhost:3000 을 엽니다.

### 4. 테스트 실행

```bash
npm test
```

순수 함수(`lib/dates.ts`, `lib/validatePlan.ts`) 단위 테스트 18개를 실행합니다.

---

## 동작 확인 순서

1. **샘플 불러오기** — 냉장고 탭을 열면 돼지고기·두부·양배추·달걀·반찬 6개 샘플이 자동으로 표시됩니다.
2. **냉동으로 옮기기** — 돼지고기 카드의 [냉동으로 옮기기] 버튼을 눌러 보관 위치를 변경합니다.
3. **3끼 요청** — 레시피 탭에서 재료를 선택하고 끼니 수를 3으로 설정한 뒤 [레시피 만들기]를 누릅니다. AI가 유통기한 순서에 맞는 3끼 계획을 반환합니다.
4. **요리 완료** — 각 끼니 카드의 [요리 완료] 버튼을 누르면 사용한 재료 비율이 차감되고, 0%가 된 재료는 냉장고 목록에서 삭제됩니다.

---

## AI 사용 방식

- **모델**: `gpt-4o-mini` (환경 변수 `OPENAI_MODEL`로 변경 가능)
- **호출 위치**: 서버 사이드 `/api/plan` 라우트 전용 — API 키가 클라이언트에 노출되지 않습니다.
- **출력 형식**: OpenAI Structured Outputs (`json_schema` strict 모드)로 스키마를 강제합니다.
- **검증 및 재시도**: 응답을 `validatePlan()`으로 검증하고 실패하면 오류 내용을 프롬프트에 주입해 1회 재시도합니다. 재시도 후에도 pct 초과만 남으면 비율을 자동 조정합니다.
- **사용자 데이터**: 재료 기록은 브라우저에만 저장하고, 레시피 요청 시 고른 재료의 이름·남은 양·남은 일수와 끼니 수만 서버를 거쳐 OpenAI로 전송(개인 식별 정보 없음)합니다.

---

## 데이터 출처

보관 기간 기준표(`data/foodTable.json`)는 미국 농무부(USDA FSIS)의
**FoodKeeper** 데이터를 사용합니다.

- 출처: [USDA FSIS FoodKeeper](https://www.foodsafety.gov/keep-food-safe/foodkeeper-app)
- 라이선스: **CC0 1.0 Public Domain** (저작권 없음, 자유롭게 활용 가능)
- 사용 필드: `DOP_Refrigerate_Min/Max`, `DOP_Freeze_Min/Max` (구매일 기준 보관 기간)
- 수록 품목: 돼지고기, 소고기(다진·스테이크), 닭고기, 달걀, 두부, 양배추 (7종)
