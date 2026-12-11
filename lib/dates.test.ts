import { describe, it, expect } from 'vitest';
import { calcDateInfo, addDays } from './dates';
import type { Ingredient, FoodTableItem } from '../types/index';

const TABLE: FoodTableItem[] = [
  { id: 'pork-chop', nameKo: '돼지고기', foodkeeperName: 'Pork, loin chops, bone-in', fridgeDays: 3, freezerDays: 120, checkedAt: '2026-12-11' },
  { id: 'tofu',      nameKo: '두부',     foodkeeperName: 'Tofu',                        fridgeDays: 7, freezerDays: 150, checkedAt: '2026-12-11' },
  { id: 'eggs',      nameKo: '달걀',     foodkeeperName: 'Eggs, in shell',              fridgeDays: 21, freezerDays: null, checkedAt: '2026-12-11' },
];

const TODAY = '2026-12-11';

function makeIng(overrides: Partial<Ingredient>): Ingredient {
  return {
    id: 'test-1',
    itemId: null,
    name: '테스트',
    storage: 'fridge',
    startDate: null,
    labelDate: null,
    labelStorage: null,
    opened: false,
    frozenAt: null,
    remainingPct: 100,
    ...overrides,
  };
}

// ── 날짜 3가지 종류 ──────────────────────────────────

describe('kind: label', () => {
  it('labelDate 있음 + 미개봉 + labelStorage=storage → kind=label', () => {
    const ing = makeIng({
      itemId: 'pork-chop',
      storage: 'fridge',
      startDate: '2026-12-10',
      labelDate: '2026-12-16',
      labelStorage: 'fridge',
      opened: false,
    });
    const info = calcDateInfo(ing, TABLE, TODAY);
    expect(info.kind).toBe('label');
    expect(info.refDate).toBe('2026-12-16');
    expect(info.daysLeft).toBe(5);
    expect(info.unusedLabelText).toBeNull();
  });
});

describe('kind: reference (냉장)', () => {
  it('기준표 품목 + startDate 있음 + 냉장 → 구매일 + fridgeDays', () => {
    const ing = makeIng({
      itemId: 'pork-chop',
      storage: 'fridge',
      startDate: '2026-12-09', // 2 days ago
      labelDate: null,
    });
    const info = calcDateInfo(ing, TABLE, TODAY);
    expect(info.kind).toBe('reference');
    // pork fridgeDays=3, startDate=Dec9 → refDate=Dec12
    expect(info.refDate).toBe('2026-12-12');
    expect(info.daysLeft).toBe(1);
    expect(info.displayText).toMatch(/참고날짜/);
  });
});

describe('kind: reference (냉동)', () => {
  it('냉동 보관 + frozenAt + freezerDays → frozenAt + freezerDays', () => {
    const ing = makeIng({
      itemId: 'tofu',
      storage: 'freezer',
      startDate: '2026-12-01',
      frozenAt: '2026-12-05',  // frozenAt takes priority over startDate
      labelDate: null,
    });
    const info = calcDateInfo(ing, TABLE, TODAY);
    expect(info.kind).toBe('reference');
    // tofu freezerDays=150, frozenAt=Dec5 → refDate=Dec5+150=May4 2027
    expect(info.refDate).toBe(addDays('2026-12-05', 150));
    expect(info.displayText).toMatch(/냉동 품질 참고날짜/);
  });
});

describe('kind: unknown', () => {
  it('직접 입력 + startDate 없음 → unknown', () => {
    const ing = makeIng({ itemId: null, startDate: null, labelDate: null });
    const info = calcDateInfo(ing, TABLE, TODAY);
    expect(info.kind).toBe('unknown');
    expect(info.refDate).toBeNull();
    expect(info.daysLeft).toBeNull();
  });

  it('기준표 품목이지만 startDate 없음(냉장) → unknown', () => {
    const ing = makeIng({ itemId: 'pork-chop', storage: 'fridge', startDate: null });
    const info = calcDateInfo(ing, TABLE, TODAY);
    expect(info.kind).toBe('unknown');
  });

  it('달걀 냉동(freezerDays=null) → unknown', () => {
    const ing = makeIng({ itemId: 'eggs', storage: 'freezer', frozenAt: TODAY });
    const info = calcDateInfo(ing, TABLE, TODAY);
    expect(info.kind).toBe('unknown');
  });
});

// ── 냉동 전환 후 labelDate 보존 ──────────────────────

describe('냉동 전환 후 labelDate 보존', () => {
  it('fridge label → freezer 이동 시 labelDate 미적용, unusedLabelText 표시', () => {
    const ing = makeIng({
      itemId: 'pork-chop',
      storage: 'freezer',       // 냉동으로 옮긴 후
      frozenAt: TODAY,
      startDate: '2026-12-10',
      labelDate: '2026-12-16',  // 원래 냉장 라벨
      labelStorage: 'fridge',   // 라벨은 냉장 기준
      opened: false,
    });
    const info = calcDateInfo(ing, TABLE, TODAY);
    // label doesn't apply (labelStorage≠storage)
    expect(info.kind).toBe('reference');
    // pork freezerDays=120, frozenAt=Dec11 → refDate=Apr10 2027
    expect(info.refDate).toBe(addDays(TODAY, 120));
    // labelDate is preserved and shown grayed
    expect(info.unusedLabelText).toMatch(/포장 표시기한/);
    expect(info.unusedLabelText).toMatch(/냉동 후/);
  });
});
