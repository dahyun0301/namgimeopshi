export interface FoodTableItem {
  id: string;
  nameKo: string;
  foodkeeperName: string;
  fridgeDays: number;
  freezerDays: number | null;
  checkedAt: string;
}

export type StorageType = 'fridge' | 'freezer';

export interface Ingredient {
  id: string;
  itemId: string | null;
  name: string;
  storage: StorageType;
  startDate: string | null;      // ISO YYYY-MM-DD, 구매일
  labelDate: string | null;
  labelStorage: StorageType | null;
  opened: boolean;
  frozenAt: string | null;       // ISO YYYY-MM-DD
  remainingPct: number;          // 0–100
}

export interface MealUse {
  ingredientId: string;
  pct: number;
}

export interface Meal {
  day: number;
  title: string;
  steps: string[];
  uses: MealUse[];
  done: boolean;
}

export interface RecipePlan {
  id: string;
  createdAt: string;
  meals: Meal[];
}
