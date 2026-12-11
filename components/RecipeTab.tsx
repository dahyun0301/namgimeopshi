'use client';

import type { Ingredient, FoodTableItem } from '@/types';

interface Props {
  ingredients: Ingredient[];
  foodTable: FoodTableItem[];
  today: string;
  onUpdate: (next: Ingredient[]) => void;
}

export default function RecipeTab({ ingredients: _i, foodTable: _f, today: _t, onUpdate: _u }: Props) {
  return (
    <div className="recipe-placeholder">
      <p style={{ fontSize: 32, marginBottom: 12 }}>🍳</p>
      <p>레시피 기능 준비 중</p>
      <p style={{ fontSize: 13, marginTop: 8, color: '#9e9e9e' }}>단계 3에서 구현됩니다.</p>
    </div>
  );
}
