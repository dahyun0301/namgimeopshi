'use client';

import { useState, useEffect, useMemo } from 'react';
import { calcDateInfo } from '@/lib/dates';
import { getPlans, savePlans } from '@/lib/storage';
import type { Ingredient, FoodTableItem, Meal } from '@/types';

interface Props {
  ingredients: Ingredient[];
  foodTable: FoodTableItem[];
  today: string;
  onUpdate: (next: Ingredient[]) => void;
}

type Status = 'idle' | 'loading' | 'success' | 'error' | 'timeout' | 'failed';

interface LocalPlan {
  id: string;
  meals: (Meal & { done: boolean })[];
}

export default function RecipeTab({ ingredients, foodTable, today, onUpdate }: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mealCount, setMealCount] = useState<2 | 3>(3);
  const [status, setStatus] = useState<Status>('idle');
  const [plan, setPlan] = useState<LocalPlan | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [attemptNum, setAttemptNum] = useState(0);
  const [wasAdjusted, setWasAdjusted] = useState(false);

  // Compute DateInfo for all ingredients
  const withInfo = useMemo(
    () => ingredients.map(ing => ({ ing, info: calcDateInfo(ing, foodTable, today) })),
    [ingredients, foodTable, today],
  );

  // Selectable = kind !== 'unknown'
  const selectable = withInfo.filter(r => r.info.kind !== 'unknown');
  const unselectable = withInfo.filter(r => r.info.kind === 'unknown');

  // Pre-select all selectable on mount / when ingredients change
  useEffect(() => {
    setSelectedIds(selectable.map(r => r.ing.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingredients.length]);

  // Load saved plan on mount — skip if undone meals reference deleted ingredients
  useEffect(() => {
    const plans = getPlans();
    if (plans.length === 0) return;
    const last = plans[plans.length - 1];
    const meals = last.meals.map(m => ({ ...m, done: m.done ?? false }));
    const validIds = new Set(ingredients.map(i => i.id));
    const hasStale = meals
      .filter(m => !m.done)
      .some(m => m.uses.some(u => !validIds.has(u.ingredientId)));
    if (!hasStale) {
      setPlan({ id: last.id, meals });
      setStatus('success');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleSelect(id: string) {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  }

  async function handleRequest() {
    const chosen = selectable
      .filter(r => selectedIds.includes(r.ing.id))
      .map(r => ({
        id: r.ing.id,
        name: r.ing.name,
        remainingPct: r.ing.remainingPct,
        daysLeft: r.info.daysLeft ?? 0,
      }));

    if (chosen.length === 0) {
      setErrorMsg('재료를 한 개 이상 선택해 주세요.');
      setStatus('error');
      return;
    }

    setStatus('loading');
    setErrorMsg('');

    try {
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ingredients: chosen, mealCount }),
        signal: AbortSignal.timeout(25_000),
      });

      const data = await res.json() as {
        plan?: { meals: Omit<Meal, 'done'>[] };
        attempt?: number;
        adjusted?: boolean;
        error?: string;
        details?: string[];
        retryErrors?: string[];
      };

      if (!res.ok) {
        if (res.status === 408) { setStatus('timeout'); return; }
        if (res.status === 422) {
          setErrorMsg('재료를 줄이거나 2끼로 바꿔 보세요.');
          setStatus('failed');
          return;
        }
        setErrorMsg(data.error ?? '요청 실패');
        setStatus('error');
        return;
      }

      if (!data.plan) { setErrorMsg('응답 형식 오류'); setStatus('error'); return; }

      setAttemptNum(data.attempt ?? 1);
      setWasAdjusted(data.adjusted ?? false);
      const newPlan: LocalPlan = {
        id: crypto.randomUUID(),
        meals: data.plan.meals.map(m => ({ ...m, done: false })),
      };
      setPlan(newPlan);
      savePlans([{ id: newPlan.id, createdAt: new Date().toISOString(), meals: newPlan.meals }]);
      setStatus('success');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        setStatus('timeout');
      } else {
        setErrorMsg('네트워크 오류가 발생했습니다.');
        setStatus('error');
      }
    }
  }

  function handleMealDone(dayIndex: number) {
    if (!plan) return;
    const meal = plan.meals[dayIndex];
    if (meal.done) return;

    // Deduct remainingPct from each used ingredient
    const updated = ingredients.map(ing => {
      const use = meal.uses.find(u => u.ingredientId === ing.id);
      if (!use) return ing;
      return { ...ing, remainingPct: Math.max(0, ing.remainingPct - use.pct) };
    }).filter(ing => ing.remainingPct > 0); // delete 0% items

    onUpdate(updated);

    const updatedPlan: LocalPlan = {
      ...plan,
      meals: plan.meals.map((m, i) => i === dayIndex ? { ...m, done: true } : m),
    };
    setPlan(updatedPlan);
    savePlans([{ id: updatedPlan.id, createdAt: new Date().toISOString(), meals: updatedPlan.meals }]);
  }

  // Compute remaining after each meal for display
  const remainingAfter = useMemo(() => {
    if (!plan) return [];
    const initial = Object.fromEntries(ingredients.map(i => [i.id, i.remainingPct]));
    const cum: Record<string, number> = {};
    return plan.meals.map(meal => {
      for (const use of meal.uses) {
        cum[use.ingredientId] = (cum[use.ingredientId] ?? 0) + use.pct;
      }
      return { ...initial };  // snapshot after cumulative usage
    }).map((_, mealIdx) => {
      const snap: Record<string, number> = {};
      for (const [id, init] of Object.entries(initial)) {
        const used = plan.meals
          .slice(0, mealIdx + 1)
          .reduce((s, m) => s + (m.uses.find(u => u.ingredientId === id)?.pct ?? 0), 0);
        snap[id] = Math.max(0, init - used);
      }
      return snap;
    });
  }, [plan, ingredients]);

  const ingName = (id: string) =>
    ingredients.find(i => i.id === id)?.name ?? '(삭제됨)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ── 재료 선택 ── */}
      <div className="form-group">
        <span className="form-label">재료 선택</span>

        {selectable.length === 0 && unselectable.length === 0 && (
          <p className="form-info">냉장고에 재료를 등록해 주세요.</p>
        )}

        {selectable.map(({ ing, info }) => (
          <label key={ing.id} className="checkbox-row" style={{ padding: '4px 0' }}>
            <input
              type="checkbox"
              checked={selectedIds.includes(ing.id)}
              onChange={() => toggleSelect(ing.id)}
              disabled={status === 'loading'}
            />
            <span>
              <strong>{ing.name}</strong>
              <span style={{ color: 'var(--muted)', fontSize: 12, marginLeft: 6 }}>
                {ing.remainingPct}% · {info.kind === 'label' || info.kind === 'reference'
                  ? (info.daysLeft !== null && info.daysLeft < 0 ? '기한 지남' : `D-${info.daysLeft ?? '?'}`)
                  : ''}
              </span>
            </span>
          </label>
        ))}

        {unselectable.length > 0 && (
          <>
            <p className="form-info" style={{ marginTop: 4 }}>
              아래 재료는 날짜 정보가 없어 선택할 수 없습니다.
            </p>
            {unselectable.map(({ ing }) => (
              <label key={ing.id} className="checkbox-row" style={{ opacity: 0.45, padding: '4px 0' }}>
                <input type="checkbox" disabled />
                <span>{ing.name}</span>
              </label>
            ))}
          </>
        )}
      </div>

      {/* ── 끼니 수 ── */}
      <div className="form-group">
        <span className="form-label">끼니 수</span>
        <div className="radio-group">
          {([2, 3] as const).map(n => (
            <label key={n} className="radio-label">
              <input
                type="radio"
                checked={mealCount === n}
                onChange={() => setMealCount(n)}
                disabled={status === 'loading'}
              />
              {n}끼
            </label>
          ))}
        </div>
      </div>

      {/* ── 요청 버튼 ── */}
      <button
        className="btn-primary"
        onClick={handleRequest}
        disabled={status === 'loading'}
      >
        {status === 'loading' ? '계획 만드는 중…' : '레시피 만들기'}
      </button>

      {/* ── 오류 메시지 ── */}
      {status === 'error' && errorMsg && (
        <p className="form-error" style={{ textAlign: 'center' }}>{errorMsg}</p>
      )}
      {status === 'failed' && (
        <p className="form-error" style={{ textAlign: 'center' }}>
          계획 생성에 실패했습니다. 재료를 줄이거나 2끼로 바꿔 보세요.
        </p>
      )}
      {status === 'timeout' && (
        <div style={{ textAlign: 'center' }}>
          <p className="form-error">요청 시간이 초과됐습니다.</p>
          <button className="btn-sm" style={{ marginTop: 8 }} onClick={handleRequest}>
            다시 요청
          </button>
        </div>
      )}

      {/* ── 레시피 플랜 ── */}
      {status === 'success' && plan && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {attemptNum === 2 && !wasAdjusted && (
            <p className="form-info" style={{ color: 'var(--warn)' }}>
              첫 번째 계획에 오류가 있어 재요청 후 생성되었습니다.
            </p>
          )}
          {wasAdjusted && (
            <p className="form-info" style={{ color: 'var(--warn)' }}>
              사용량을 남은 양에 맞게 조정했습니다.
            </p>
          )}

          {plan.meals.map((meal, idx) => {
            const afterSnap = remainingAfter[idx] ?? {};
            const ingLine = meal.uses
              .map(u => `${ingName(u.ingredientId)} → ${afterSnap[u.ingredientId] ?? 0}%`)
              .join(' · ');
            return (
              <div key={meal.day} className="meal-wrapper">
                <div className="meal-section-title">{meal.day}일차</div>
                <div className="ing-card" style={{ opacity: meal.done ? 0.55 : 1 }}>
                  <div className="meal-day-title">
                    {meal.title}{meal.done && ' ✓'}
                  </div>

                  {ingLine && (
                    <p className="meal-ing-line">{ingLine}</p>
                  )}

                  <ol className="meal-steps">
                    {meal.steps.map((s, i) => <li key={i}>{s}</li>)}
                  </ol>

                  {!meal.done && (
                    <button
                      className="pill-btn"
                      style={{ background: 'var(--primary-bg)', color: 'var(--primary)' }}
                      onClick={() => handleMealDone(idx)}
                    >
                      요리 완료
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
