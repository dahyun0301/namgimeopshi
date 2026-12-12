'use client';

import { useState, useEffect, useCallback } from 'react';
import { getIngredients, saveIngredients, savePlans } from '@/lib/storage';
import FridgeTab from '@/components/FridgeTab';
import RegisterTab from '@/components/RegisterTab';
import RecipeTab from '@/components/RecipeTab';
import foodTable from '@/data/foodTable.json';
import type { Ingredient } from '@/types';

type TabId = 'fridge' | 'register' | 'recipe';

function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export default function Page() {
  const [tab, setTab] = useState<TabId>('fridge');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [storageError, setStorageError] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState('');
  const [planKey, setPlanKey] = useState(0);

  useEffect(() => {
    setIngredients(getIngredients());
    setToday(todayISO());
    setMounted(true);
  }, []);

  const updateIngredients = useCallback((next: Ingredient[]) => {
    setIngredients(next);
    if (!saveIngredients(next)) setStorageError(true);
  }, []);

  if (!mounted) return null;

  const TAB_LABELS: Record<TabId, string> = {
    fridge: '냉장고',
    register: '재료 등록',
    recipe: '레시피',
  };

  return (
    <div className="app">
      {storageError && (
        <div className="error-banner">
          저장소 오류: 데이터가 저장되지 않을 수 있습니다. 브라우저 설정을 확인하세요.
        </div>
      )}

      <main className="tab-content">
        {tab === 'fridge' && (
          <FridgeTab
            ingredients={ingredients}
            foodTable={foodTable}
            today={today}
            onUpdate={updateIngredients}
            onGoRegister={() => setTab('register')}
            onSampleLoaded={() => { savePlans([]); setPlanKey(k => k + 1); }}
          />
        )}
        {tab === 'register' && (
          <RegisterTab
            foodTable={foodTable}
            today={today}
            onSaved={ing => {
              updateIngredients([...ingredients, ing]);
              setTab('fridge');
            }}
          />
        )}
        {tab === 'recipe' && (
          <RecipeTab
            key={planKey}
            ingredients={ingredients}
            foodTable={foodTable}
            today={today}
            onUpdate={updateIngredients}
          />
        )}
      </main>

      <nav className="tab-bar">
        {(['fridge', 'register', 'recipe'] as const).map(t => (
          <button
            key={t}
            className={`tab-btn${tab === t ? ' active' : ''}`}
            onClick={() => setTab(t)}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </nav>
    </div>
  );
}
