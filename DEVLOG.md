# DEVLOG — 남김없이

## 2026-12-11

### 단계 1: 프로젝트 생성 + D1 기준표

#### 발견
- **이슈**: USDA FSIS `foodkeeper.json` 서버가 자동화 요청에 HTTP 403 반환
  - 원인: 서버 측 bot 차단
  - 해결: 사용자가 브라우저에서 직접 다운로드 후 `data/foodkeeper.json` 저장
  - 재확인: ✅ 파싱 성공

- **이슈**: FoodKeeper JSON 구조가 예상과 다름
  - 원인: `sheets[n].data` 배열의 각 행이 단일-속성 객체 배열 (열 1개 = 객체 1개)
  - 예: `data[0]` = `[{ID:1.0}, {Category_ID:7.0}, {Name:"Butter"}, ...]`
  - 해결: `Flatten-Row` 함수로 모든 속성을 단일 해시맵으로 평탄화
  - 재확인: ✅ 7개 품목 추출 정상

#### 설계 변경
- **대파 제외**: FoodKeeper에 `scallion` / `green onion` 항목 없음 (Leeks만 존재)
  - 지시문 "FoodKeeper에 없는 후보는 넣지 않는다" 준수
  - 대파 → 미포함, 7개 품목으로 확정 (범위 6~8 내)
  - 설계 변경: 대파는 FoodKeeper에 없어 기준표에서 제외, 직접 입력 시 날짜 정보 없음으로 처리

- **저장 기간 필드**: `Refrigerate_Min/Max`가 아닌 `DOP_Refrigerate_Min/Max` 사용
  - FoodKeeper에서 Date Of Purchase 기준 필드가 실제 데이터를 보유
  - 기간 범위 → 짧은 쪽 선택, Weeks×7 / Months×30 환산
  - 전 품목 `DOP_Refrigerate_*` / `DOP_Freeze_*` 사용 (구매 후 기준)
  - 개봉 후(`Refrigerate_After_Opening_*`) 값 사용 항목 없음 → `basis` 필드 추가 불필요

- **닭고기 항목**: 최종 `Chicken, whole` (ID 113), nameKo "닭고기 (통닭 기준)", freezerDays 360일

- **보관 시작일 → 구매일로 명확히 함**
  - 이유: 출처 값이 구매일 기준(FoodKeeper DOP_Refrigerate_*/DOP_Freeze_*)
  - UI 등록 화면 레이블: "보관 시작일" → "구매일"
  - 내부 필드명은 `startDate` 유지, 참고날짜 계산: `startDate(=구매일) + fridgeDays`
  - "구매일 모름" 체크 시 startDate = null, 참고날짜 계산 불가 → `unknown` 처리

- **달걀 냉동 null 처리**: FoodKeeper `Freeze_Metric = "Not Recommended"`
  - freezerDays = null → UI에서 [냉동으로 옮기기] 버튼 숨김 처리 예정

## 2026-12-11 (단계 3: /api/plan + 레시피 화면)

### 발견
- **이슈**: `/api/plan` 첫 번째 호출 시 검증 attempt=2 (재요청 발생)
  - 조건: 선택 재료 돼지고기(D-3)·양배추(D-7)·두부(D-4), 3끼
  - 원인: 초기 route.ts에 검증 실패 로그 없어 1회차 오류 내용 미확인
  - 수정: `console.warn('[/api/plan] attempt 1 validation failed:', errors)` 추가
  - 2회차 결과: 전 규칙 통과 — 끼니1 돼지고기두부찌개, 끼니2 돼지고기양배추볶음, 끼니3 두부&양배추샐러드
  - 재료별 최종 사용량: 돼지고기 100%, 양배추 100%, 두부 100% (전량 소진)
  - 재확인: ✅ validatePlan 4개 규칙 모두 통과
    1. 끼니 수 3개 ✓
    2. ingredientId 전부 선택 목록 내 ✓
    3. 재료별 pct 합 ≤ remainingPct ✓
    4. day k 끼니 재료 daysLeft ≥ k−1 ✓

### 설계 변경
- **attempt 필드 응답에 포함**: 클라이언트에서 재요청 여부를 UI로 표시 가능
  - attempt=2이면 "첫 번째 계획에 오류가 있어 재요청 후 생성되었습니다" 안내

- **샘플 데이터 변경** (단계 2 구현 예정):
  - ④ 대파 → 양배추(표시기한 없음, 시작일 있음 → 참고날짜)
  - ⑤ 신규: 달걀(표시기한 없음, 시작일 있음 → 참고날짜)
  - ⑥ 만든 날 모르는 반찬(직접 입력, 시작일 모름 → 날짜 정보 없음)

### /api/plan 5회 반복 호출 결과 (2026-12-11)

조건: 재료 돼지고기(D-3)·양배추(D-7)·두부(D-4), 3끼, 로컬 개발 서버

| 호출 | 최종 attempt | 1회차 검증 실패 이유 | 응답 시간 |
|:---:|:---:|:---|---:|
| 1 | 1 | 없음 (1회차 성공) | 8,845 ms |
| 2 | fail | 미수집¹ — 2회차도 pct 초과: 양배추 200%>100%, 두부 200%>100% | 11,983 ms |
| 3 | fail | 미수집¹ — 2회차도 pct 초과: 양배추 150%>100%, 두부 200%>100% | 9,307 ms |
| 4 | fail | 미수집¹ — 2회차도 pct 초과: 양배추 200%>100%, 두부 200%>100% | 8,662 ms |
| 5 | 1 | 없음 (1회차 성공) | 4,882 ms |

¹ fail 케이스의 1회차 실패 이유는 `console.warn` 서버 로그에만 기록되며 클라이언트 응답에 포함되지 않음.
  `retryErrors` 필드는 2회차 성공 시에만 응답에 포함됨.

#### 관찰
- 5회 중 2회 1회차 성공, 3회 2-attempt 모두 실패(422)
- 실패 패턴: 모델이 동일 재료를 여러 끼니에 중복 100% 배정 → 합계 pct 초과
- 성공률 2/5 — 재시도 로직만으로 커버 불충분, 프롬프트 보강 여지 있음
