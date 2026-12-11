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

- **저장 기간 필드**: `Refrigerate_Min/Max`가 아닌 `DOP_Refrigerate_Min/Max` 사용
  - FoodKeeper에서 Date Of Purchase 기준 필드가 실제 데이터를 보유
  - 기간 범위 → 짧은 쪽 선택, Weeks×7 / Months×30 환산
