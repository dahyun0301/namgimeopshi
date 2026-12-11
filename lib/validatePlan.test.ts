import { describe, it, expect } from 'vitest';
import { validatePlan } from './validatePlan';
import type { ApiPlan, SelectedIngredient } from './validatePlan';

const SELECTED: SelectedIngredient[] = [
  { id: 'ing-1', name: '돼지고기', remainingPct: 100, daysLeft: 5 },
  { id: 'ing-2', name: '두부',     remainingPct: 50,  daysLeft: 2 },
];

function makePlan(overrides?: Partial<ApiPlan>): ApiPlan {
  return {
    meals: [
      { day: 1, title: '두부 볶음', steps: ['볶는다'], uses: [{ ingredientId: 'ing-2', pct: 30 }] },
      { day: 2, title: '돼지고기 구이', steps: ['굽는다'], uses: [{ ingredientId: 'ing-1', pct: 60 }] },
    ],
    ...overrides,
  };
}

// ── 검증 실패 3종 ────────────────────────────────────

describe('validatePlan: 실패', () => {
  it('선택하지 않은 재료 ID → 오류', () => {
    const plan = makePlan({
      meals: [{ day: 1, title: '알 수 없는 재료', steps: [], uses: [{ ingredientId: 'ing-999', pct: 10 }] }],
    });
    const result = validatePlan(plan, SELECTED, 1);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('ing-999'))).toBe(true);
  });

  it('사용량 합계가 remainingPct 초과 → 오류', () => {
    const plan: ApiPlan = {
      meals: [
        { day: 1, title: '두부1', steps: [], uses: [{ ingredientId: 'ing-2', pct: 30 }] },
        { day: 2, title: '두부2', steps: [], uses: [{ ingredientId: 'ing-2', pct: 30 }] }, // cumulative 60 > 50
      ],
    };
    const result = validatePlan(plan, SELECTED, 2);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('두부'))).toBe(true);
  });

  it('기한 지난 재료를 늦은 날에 사용 → 오류', () => {
    const shortLived: SelectedIngredient[] = [
      { id: 'ing-1', name: '돼지고기', remainingPct: 100, daysLeft: 0 }, // expires today
    ];
    // Using on day 2 requires daysLeft >= 1
    const plan: ApiPlan = {
      meals: [{ day: 2, title: '돼지고기 볶음', steps: [], uses: [{ ingredientId: 'ing-1', pct: 50 }] }],
    };
    const result = validatePlan(plan, shortLived, 1);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('돼지고기'))).toBe(true);
  });
});

// ── 검증 통과 1종 ─────────────────────────────────────

describe('validatePlan: 통과', () => {
  it('모든 규칙 충족 → valid=true', () => {
    const result = validatePlan(makePlan(), SELECTED, 2);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});
