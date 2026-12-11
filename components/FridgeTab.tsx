'use client';

import { useMemo } from 'react';
import { calcDateInfo, formatDday } from '@/lib/dates';
import type { Ingredient, FoodTableItem } from '@/types';

interface Props {
  ingredients: Ingredient[];
  foodTable: FoodTableItem[];
  today: string;
  onUpdate: (next: Ingredient[]) => void;
  onGoRegister: () => void;
}

function addDaysToISO(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function generateSampleData(today: string): Ingredient[] {
  const uid = () => crypto.randomUUID();
  return [
    {
      id: uid(), itemId: 'pork-chop', name: '돼지고기 (생, 구이/덩어리)',
      storage: 'fridge', startDate: addDaysToISO(today, -1),
      labelDate: addDaysToISO(today, 5), labelStorage: 'fridge',
      opened: false, frozenAt: null, remainingPct: 100,
    },
    {
      id: uid(), itemId: 'pork-chop', name: '돼지고기 (생, 구이/덩어리)',
      storage: 'fridge', startDate: addDaysToISO(today, -1),
      labelDate: addDaysToISO(today, 3), labelStorage: 'fridge',
      opened: false, frozenAt: null, remainingPct: 100,
    },
    {
      id: uid(), itemId: 'tofu', name: '두부',
      storage: 'fridge', startDate: addDaysToISO(today, -2),
      labelDate: addDaysToISO(today, 4), labelStorage: 'fridge',
      opened: false, frozenAt: null, remainingPct: 100,
    },
    {
      id: uid(), itemId: 'cabbage', name: '양배추',
      storage: 'fridge', startDate: addDaysToISO(today, -2),
      labelDate: null, labelStorage: null,
      opened: false, frozenAt: null, remainingPct: 100,
    },
    {
      id: uid(), itemId: 'eggs', name: '달걀 (껍데기째)',
      storage: 'fridge', startDate: addDaysToISO(today, -3),
      labelDate: null, labelStorage: null,
      opened: false, frozenAt: null, remainingPct: 100,
    },
    {
      id: uid(), itemId: null, name: '남은 반찬',
      storage: 'fridge', startDate: null,
      labelDate: null, labelStorage: null,
      opened: false, frozenAt: null, remainingPct: 100,
    },
  ];
}

function ddayClass(daysLeft: number | null): string {
  if (daysLeft === null) return 'unknown';
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 3) return 'urgent';
  return 'ok';
}

export default function FridgeTab({ ingredients, foodTable, today, onUpdate, onGoRegister }: Props) {
  const rows = useMemo(() =>
    ingredients.map(ing => ({
      ing,
      info: calcDateInfo(ing, foodTable, today),
    })),
    [ingredients, foodTable, today],
  );

  const unknown = rows.filter(r => r.info.kind === 'unknown');
  const known = rows
    .filter(r => r.info.kind !== 'unknown')
    .sort((a, b) => {
      if (!a.info.refDate) return 1;
      if (!b.info.refDate) return -1;
      return a.info.refDate < b.info.refDate ? -1 : 1;
    });

  function handleDelete(id: string) {
    onUpdate(ingredients.filter(i => i.id !== id));
  }

  function handleFreeze(id: string) {
    onUpdate(ingredients.map(i =>
      i.id === id ? { ...i, storage: 'freezer', frozenAt: today } : i,
    ));
  }

  function handleLoadSample() {
    onUpdate(generateSampleData(today));
  }

  function canFreeze(ing: Ingredient, daysLeft: number | null): boolean {
    if (ing.storage !== 'fridge') return false;
    if (daysLeft !== null && daysLeft < 0) return false;
    // Hide if food table says no freezer (e.g. eggs)
    if (ing.itemId) {
      const item = foodTable.find(f => f.id === ing.itemId);
      if (item && item.freezerDays === null) return false;
    }
    return true;
  }

  function IngCard({ ing, info }: typeof rows[0]) {
    const dl = info.daysLeft;
    const cls = ddayClass(dl);
    const expired = dl !== null && dl < 0;
    return (
      <div className={`ing-card${expired ? ' expired' : dl !== null && dl <= 3 ? ' urgent' : ''}`}>
        <div className="ing-top">
          <span className="ing-name">{ing.name}</span>
          <span className={`dday ${cls}`}>{formatDday(dl) || '—'}</span>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="storage-pill">{ing.storage === 'fridge' ? '냉장' : '냉동'}</span>
          <span className="date-line">{info.displayText}</span>
        </div>

        {info.unusedLabelText && (
          <div className="unused-label">{info.unusedLabelText}</div>
        )}

        <div className="remaining-row">
          <div className="remaining-bar">
            <div className="remaining-bar-fill" style={{ width: `${ing.remainingPct}%` }} />
          </div>
          <span>{ing.remainingPct}%</span>
        </div>

        <div className="card-actions">
          {canFreeze(ing, dl) && (
            <button className="btn-sm freeze" onClick={() => handleFreeze(ing.id)}>
              냉동으로 옮기기
            </button>
          )}
          <button className="btn-sm del" onClick={() => handleDelete(ing.id)}>
            삭제
          </button>
        </div>
      </div>
    );
  }

  const hasItems = ingredients.length > 0;

  return (
    <>
      <button className="sample-btn" onClick={handleLoadSample}>
        샘플 불러오기 (기존 데이터를 6개 샘플로 교체)
      </button>

      {!hasItems && (
        <div className="empty-state">
          <p>등록된 재료가 없습니다.</p>
          <p style={{ marginTop: 8 }}>
            <button
              className="btn-sm"
              style={{ fontSize: 14, padding: '8px 16px' }}
              onClick={onGoRegister}
            >
              재료 등록하기
            </button>
          </p>
        </div>
      )}

      {unknown.length > 0 && (
        <>
          <div className="section-label warn">확인 필요</div>
          {unknown.map(r => <IngCard key={r.ing.id} {...r} />)}
        </>
      )}

      {known.length > 0 && unknown.length > 0 && (
        <div className="section-label">기한 순</div>
      )}
      {known.map(r => <IngCard key={r.ing.id} {...r} />)}

      {hasItems && (
        <p className="disclaimer">
          참고날짜는 USDA FSIS FoodKeeper 기준(냉장 4°C·냉동 −18°C 이하 가정)이며
          먹어도 되는지는 판단하지 않습니다.
        </p>
      )}
    </>
  );
}
