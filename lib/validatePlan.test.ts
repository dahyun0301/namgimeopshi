import { describe, it, expect } from 'vitest';
import { validatePlan, adjustPcts, isPctOverflowOnly } from './validatePlan';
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

// ── adjustPcts 단위 테스트 ─────────────────────────────

describe('adjustPcts', () => {
  it('초과 없으면 원본 그대로 반환', () => {
    const plan = makePlan(); // ing-2 30% ≤ 50%, ing-1 60% ≤ 100%
    const adjusted = adjustPcts(plan, SELECTED);
    expect(adjusted.meals[0].uses[0].pct).toBe(30);
    expect(adjusted.meals[1].uses[0].pct).toBe(60);
  });

  it('1재료 2끼니 각 100% → 합이 보유량 이하로 조정', () => {
    const sel: SelectedIngredient[] = [
      { id: 'ing-1', name: '양배추', remainingPct: 100, daysLeft: 7 },
    ];
    const plan: ApiPlan = {
      meals: [
        { day: 1, title: '끼니1', steps: [], uses: [{ ingredientId: 'ing-1', pct: 100 }] },
        { day: 2, title: '끼니2', steps: [], uses: [{ ingredientId: 'ing-1', pct: 100 }] },
      ],
    };
    const result = adjustPcts(plan, sel);
    const total = result.meals.reduce(
      (s, m) => s + (m.uses.find(u => u.ingredientId === 'ing-1')?.pct ?? 0), 0,
    );
    expect(total).toBeLessThanOrEqual(100);
    expect(result.meals.every(m => m.uses.every(u => u.pct >= 1))).toBe(true);
  });

  it('복수 재료 초과 → 각각 독립적으로 조정', () => {
    const sel: SelectedIngredient[] = [
      { id: 'a', name: '양배추', remainingPct: 60, daysLeft: 7 },
      { id: 'b', name: '두부',   remainingPct: 80, daysLeft: 4 },
    ];
    const plan: ApiPlan = {
      meals: [
        { day: 1, title: '끼니1', steps: [], uses: [{ ingredientId: 'a', pct: 100 }, { ingredientId: 'b', pct: 100 }] },
        { day: 2, title: '끼니2', steps: [], uses: [{ ingredientId: 'a', pct: 100 }, { ingredientId: 'b', pct: 100 }] },
      ],
    };
    const result = adjustPcts(plan, sel);
    const totalA = result.meals.reduce((s, m) => s + (m.uses.find(u => u.ingredientId === 'a')?.pct ?? 0), 0);
    const totalB = result.meals.reduce((s, m) => s + (m.uses.find(u => u.ingredientId === 'b')?.pct ?? 0), 0);
    expect(totalA).toBeLessThanOrEqual(60);
    expect(totalB).toBeLessThanOrEqual(80);
    expect(result.meals.every(m => m.uses.every(u => u.pct >= 1))).toBe(true);
  });

  it('조정 후 validatePlan 통과 (pct 초과만 있던 경우)', () => {
    const sel: SelectedIngredient[] = [
      { id: 'ing-1', name: '돼지고기', remainingPct: 100, daysLeft: 5 },
      { id: 'ing-2', name: '두부',     remainingPct: 50,  daysLeft: 2 },
    ];
    const plan: ApiPlan = {
      meals: [
        { day: 1, title: '끼니1', steps: [], uses: [{ ingredientId: 'ing-2', pct: 50 }] },
        { day: 2, title: '끼니2', steps: [], uses: [{ ingredientId: 'ing-2', pct: 50 }] }, // total 100 > 50
      ],
    };
    const adjusted = adjustPcts(plan, sel);
    const v = validatePlan(adjusted, sel, 2);
    expect(v.valid).toBe(true);
  });
});

describe('isPctOverflowOnly', () => {
  it('pct 초과 메시지만 있으면 true', () => {
    expect(isPctOverflowOnly(['두부: 사용량 합계 200% > 보유량 100%'])).toBe(true);
  });

  it('다른 오류 섞이면 false', () => {
    expect(isPctOverflowOnly(['두부: 사용량 합계 200% > 보유량 100%', '끼니 수 불일치: 요청 3개, 응답 2개'])).toBe(false);
  });

  it('빈 배열이면 false', () => {
    expect(isPctOverflowOnly([])).toBe(false);
  });
});
