import type { Ingredient, FoodTableItem } from '@/types';

export interface DateInfo {
  kind: 'label' | 'reference' | 'unknown';
  refDate: string | null;
  daysLeft: number | null;
  displayText: string;
  unusedLabelText: string | null; // grayed-out text when labelDate exists but doesn't apply
}

// Pure helpers — no Date.now(), always pass today as param

function toLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatMD(iso: string): string {
  const d = toLocalDate(iso);
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`;
}

function formatYMD(iso: string): string {
  const d = toLocalDate(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(iso: string, days: number): string {
  const d = toLocalDate(iso);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export function diffDays(from: string, to: string): number {
  return Math.round(
    (toLocalDate(to).getTime() - toLocalDate(from).getTime()) / 86_400_000,
  );
}

export function calcDateInfo(
  ing: Ingredient,
  foodTable: FoodTableItem[],
  today: string,
): DateInfo {
  const item = ing.itemId ? foodTable.find(f => f.id === ing.itemId) ?? null : null;

  // Does the package label apply?
  const labelApplies =
    ing.labelDate !== null &&
    ing.opened === false &&
    ing.labelStorage === ing.storage;

  // Build grayed-out text for an inapplicable labelDate
  let unusedLabelText: string | null = null;
  if (ing.labelDate !== null && !labelApplies) {
    const reasons: string[] = [];
    if (ing.opened) reasons.push('개봉 후');
    if (ing.labelStorage !== ing.storage) reasons.push('냉동 후');
    const reason = reasons.length > 0 ? reasons.join('/') : '조건 변경 후';
    unusedLabelText = `포장 표시기한 ${formatMD(ing.labelDate)} (${reason}에는 적용하지 않음)`;
  }

  // Case 1 — label applies
  if (labelApplies && ing.labelDate !== null) {
    const dl = diffDays(today, ing.labelDate);
    return {
      kind: 'label',
      refDate: ing.labelDate,
      daysLeft: dl,
      displayText: `포장 표시기한 ${formatMD(ing.labelDate)}`,
      unusedLabelText: null,
    };
  }

  // Case 2 — food-table reference date
  if (item) {
    if (ing.storage === 'fridge' && item.fridgeDays !== null && ing.startDate !== null) {
      const refDate = addDays(ing.startDate, item.fridgeDays);
      return {
        kind: 'reference',
        refDate,
        daysLeft: diffDays(today, refDate),
        displayText: `참고날짜 ${formatMD(refDate)} · 보관 관리용, 먹기 전 상태 확인`,
        unusedLabelText,
      };
    }
    if (ing.storage === 'freezer' && item.freezerDays !== null) {
      const base = ing.frozenAt ?? ing.startDate;
      if (base !== null) {
        const refDate = addDays(base, item.freezerDays);
        return {
          kind: 'reference',
          refDate,
          daysLeft: diffDays(today, refDate),
          displayText: `냉동 품질 참고날짜 ${formatYMD(refDate)} · 품질 기준`,
          unusedLabelText,
        };
      }
    }
  }

  // Case 3 — unknown
  return {
    kind: 'unknown',
    refDate: null,
    daysLeft: null,
    displayText: '날짜 정보 없음 · 상태를 직접 확인하세요',
    unusedLabelText,
  };
}

export function formatDday(daysLeft: number | null): string {
  if (daysLeft === null) return '';
  if (daysLeft < 0) return '기한 지남';
  if (daysLeft === 0) return 'D-Day';
  return `D-${daysLeft}`;
}
